import type { MatchSheet } from "./index.js";

type Scope = { source: string; teamId: string };

export type SessionType = "TRAINING" | "MATCH" | "RECOVERY" | "OTHER";

export type SourceRecord = Pick<MatchSheet, "source" | "id" | "startsAt"> & {
  type: SessionType | null;
  opponent: string | null;
  players: { externalId: string; name: string | null }[];
};

export type MatchContext = {
  team: { id: string; timeZone: string };
  season: { startDate: string; endDate: string };
  sessions: {
    id: string;
    teamId: string;
    type: SessionType;
    cancelled: boolean;
    startsAt: Date;
    endsAt: Date;
    opponent: string | null;
  }[];
  players: { id: string; teamId: string; name: string }[];
  sessionLinks: (Scope & { externalId: string; sessionId: string })[];
  playerLinks: (Scope & { externalId: string; playerId: string })[];
  playerAliases: (Scope & { name: string; playerId: string })[];
};

export type Contradiction = "cancelled" | "type" | "time" | "opponent";

export type SessionDecision =
  | { outcome: "matched"; sessionId: string }
  | { outcome: "missing"; reason: "outside_season" | "no_session_on_date" }
  | {
      outcome: "conflict";
      reason:
        | "links_disagree"
        | "linked_session_out_of_scope"
        | "linked_session_cancelled"
        | "several_compatible_sessions"
        | "session_linked_to_other_record";
      sessionIds: string[];
    }
  | {
      outcome: "conflict";
      reason: "no_compatible_session";
      candidates: { sessionId: string; contradictions: Contradiction[] }[];
    };

export type PlayerDecision = { externalId: string } & (
  | { outcome: "matched"; playerId: string }
  | { outcome: "missing"; reason: "not_linked"; suggestedPlayerIds: string[] }
  | {
      outcome: "conflict";
      reason:
        | "players_disagree"
        | "player_not_on_team"
        | "player_linked_to_other_id"
        | "player_matched_twice";
      playerIds: string[];
    }
);

export type RecordDecision = {
  session: SessionDecision;
  players: PlayerDecision[];
};

type Session = MatchContext["sessions"][number];

const EARLY_START_MS = 60 * 60 * 1000;
const MARKS = /\p{M}/gu;
const DOTTED_INITIALS = /(?<!\p{L})\p{L}\./gu;
const TWO_LETTERS = /^\p{L}{2}$/u;
const NOT_WORD = /[^\p{L}\p{N}]+/u;
const SPACES = /\s+/g;

const distinct = (ids: string[]) => [...new Set(ids)].sort();

const wordsOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(MARKS, "")
    .replace(DOTTED_INITIALS, "")
    .toLowerCase()
    .split(NOT_WORD)
    .filter((word) => word !== "" && !TWO_LETTERS.test(word));

const covers = (words: string[], others: string[]) =>
  others.every((word) => words.includes(word));

function sameOpponent(left: string, right: string) {
  const [a, b] = [wordsOf(left), wordsOf(right)];
  return a.length > 0 && b.length > 0 && (covers(a, b) || covers(b, a));
}

const aliasText = (name: string) =>
  name.normalize("NFC").trim().replace(SPACES, " ").toLowerCase();

const localDay = (instant: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);

function contradictionsOf(
  record: SourceRecord,
  session: Session
): Contradiction[] {
  const start = Date.parse(record.startsAt);
  const type = record.opponent === null ? record.type : "MATCH";
  const checks: [Contradiction, boolean][] = [
    ["cancelled", session.cancelled],
    ["type", type !== null && type !== session.type],
    [
      "time",
      start < session.startsAt.getTime() - EARLY_START_MS ||
        start >= session.endsAt.getTime(),
    ],
    [
      "opponent",
      record.opponent !== null &&
        session.opponent !== null &&
        !sameOpponent(record.opponent, session.opponent),
    ],
  ];
  return checks.flatMap(([contradiction, applies]) =>
    applies ? [contradiction] : []
  );
}

function decideSession(
  record: SourceRecord,
  { team, season, sessions, sessionLinks }: MatchContext
): SessionDecision {
  const dayOf = (instant: Date) => localDay(instant, team.timeZone);
  const inSeason = (date: string) =>
    date >= season.startDate && date <= season.endDate;
  const conflict = (
    reason: Extract<SessionDecision, { sessionIds: string[] }>["reason"],
    sessionIds: string[]
  ): SessionDecision => ({ outcome: "conflict", reason, sessionIds });

  const day = dayOf(new Date(record.startsAt));
  if (!inSeason(day)) {
    return { outcome: "missing", reason: "outside_season" };
  }
  const linked = distinct(
    sessionLinks
      .filter((link) => link.externalId === record.id)
      .map((link) => link.sessionId)
  );
  if (linked.length > 1) {
    return conflict("links_disagree", linked);
  }
  const [linkedId] = linked;
  if (linkedId !== undefined) {
    const session = sessions.find(({ id }) => id === linkedId);
    if (!(session && inSeason(dayOf(session.startsAt)))) {
      return conflict("linked_session_out_of_scope", linked);
    }
    return session.cancelled
      ? conflict("linked_session_cancelled", linked)
      : { outcome: "matched", sessionId: linkedId };
  }

  const candidates = sessions
    .filter((session) => dayOf(session.startsAt) === day)
    .map((session) => ({
      sessionId: session.id,
      contradictions: contradictionsOf(record, session),
    }))
    .sort((a, b) => (a.sessionId < b.sessionId ? -1 : 1));
  if (candidates.length === 0) {
    return { outcome: "missing", reason: "no_session_on_date" };
  }
  const compatible = candidates
    .filter(({ contradictions }) => contradictions.length === 0)
    .map((candidate) => candidate.sessionId);
  if (compatible.length > 1) {
    return conflict("several_compatible_sessions", compatible);
  }
  const [sessionId] = compatible;
  if (sessionId === undefined) {
    return {
      outcome: "conflict",
      reason: "no_compatible_session",
      candidates,
    };
  }
  return sessionLinks.some((link) => link.sessionId === sessionId)
    ? conflict("session_linked_to_other_record", compatible)
    : { outcome: "matched", sessionId };
}

function decidePlayer(
  { externalId, name }: SourceRecord["players"][number],
  { players, playerLinks, playerAliases }: MatchContext
): PlayerDecision {
  const conflict = (
    reason: Extract<PlayerDecision, { playerIds: string[] }>["reason"],
    playerIds: string[]
  ): PlayerDecision => ({
    externalId,
    outcome: "conflict",
    reason,
    playerIds,
  });

  const linked = distinct(
    playerLinks
      .filter((link) => link.externalId === externalId)
      .map((link) => link.playerId)
  );
  const text = aliasText(name ?? "");
  const aliased = distinct(
    playerAliases
      .filter((alias) => text !== "" && aliasText(alias.name) === text)
      .map((alias) => alias.playerId)
  );
  const words = wordsOf(name ?? "");
  const similar = players.filter((player) =>
    wordsOf(player.name).some((word) => words.includes(word))
  );
  const similarIds = distinct(similar.map((player) => player.id));
  if (linked.length === 0 && aliased.length === 0) {
    return {
      externalId,
      outcome: "missing",
      reason: "not_linked",
      suggestedPlayerIds: similarIds,
    };
  }

  const namesakeIds = similar
    .filter((player) => wordsOf(player.name).join(" ") === words.join(" "))
    .map((player) => player.id);
  const named = aliased.length > 0 ? aliased : similarIds;
  const others = linked.length > 0 ? named : [...aliased, ...namesakeIds];
  const claimed = others.includes(linked[0])
    ? linked
    : distinct([...linked, ...others]);
  if (claimed.length > 1) {
    return conflict("players_disagree", claimed);
  }
  const [playerId] = claimed;
  if (!players.some((player) => player.id === playerId)) {
    return conflict("player_not_on_team", claimed);
  }
  if (
    linked.length === 0 &&
    playerLinks.some((link) => link.playerId === playerId)
  ) {
    return conflict("player_linked_to_other_id", claimed);
  }
  return { externalId, outcome: "matched", playerId };
}

function rejectSharedPlayers(decisions: PlayerDecision[]): PlayerDecision[] {
  const claimed = decisions.flatMap((decision) =>
    decision.outcome === "matched" ? [decision.playerId] : []
  );
  return decisions.map((decision) =>
    decision.outcome === "matched" &&
    claimed.indexOf(decision.playerId) !==
      claimed.lastIndexOf(decision.playerId)
      ? {
          externalId: decision.externalId,
          outcome: "conflict",
          reason: "player_matched_twice",
          playerIds: [decision.playerId],
        }
      : decision
  );
}

export function matchRecord(
  record: SourceRecord,
  context: MatchContext
): RecordDecision {
  const ofTeam = (row: { teamId: string }) => row.teamId === context.team.id;
  const ofSource = (row: Scope) => ofTeam(row) && row.source === record.source;
  const scoped: MatchContext = {
    team: context.team,
    season: context.season,
    sessions: context.sessions.filter(ofTeam),
    players: context.players.filter(ofTeam),
    sessionLinks: context.sessionLinks.filter(ofSource),
    playerLinks: context.playerLinks.filter(ofSource),
    playerAliases: context.playerAliases.filter(ofSource),
  };
  return {
    session: decideSession(record, scoped),
    players: rejectSharedPlayers(
      record.players.map((player) => decidePlayer(player, scoped))
    ),
  };
}
