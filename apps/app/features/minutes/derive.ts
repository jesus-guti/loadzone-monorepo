import {
  FULL_MATCH_LENGTH_DEFAULT,
  SHARED_SESSION_MINUTES_DEFAULT,
} from "@repo/database/session-minutes";

export const DEFAULT_PROMPT_HOUR = 20;

export const FORMATIONS = [
  "F_4_4_2",
  "F_4_3_3",
  "F_4_2_3_1",
  "F_3_5_2",
  "F_5_3_2",
  "F_5_4_1",
  "F_3_4_3",
] as const;

export type Formation = (typeof FORMATIONS)[number];

export const FORMATION_LABEL: Record<Formation, string> = {
  F_4_4_2: "4-4-2",
  F_4_3_3: "4-3-3",
  F_4_2_3_1: "4-2-3-1",
  F_3_5_2: "3-5-2",
  F_5_3_2: "5-3-2",
  F_5_4_1: "5-4-1",
  F_3_4_3: "3-4-3",
};

export type StoredLineup = {
  readonly formation: Formation;
  readonly players: readonly {
    readonly playerId: string;
    readonly role: "STARTER" | "BENCH";
    readonly sortOrder: number;
  }[];
};

export type LineupStart = {
  readonly formation: Formation;
  readonly starterIds: readonly string[];
  readonly benchIds: readonly string[];
};

function idsByRole(
  players: StoredLineup["players"],
  role: "STARTER" | "BENCH"
): string[] {
  return players
    .filter((player) => player.role === role)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((player) => player.playerId);
}

/**
 * What a match's lineup editor opens with. A saved lineup wins whole. A new one
 * takes the system from the Team and only the players from the previous match,
 * leaving out those no longer on the active roster (they cannot be saved).
 */
export function matchLineupStart(input: {
  readonly saved: StoredLineup | null;
  readonly previous: StoredLineup | null;
  readonly teamDefault: Formation;
  readonly activePlayerIds: ReadonlySet<string>;
}): LineupStart {
  const copied = input.previous?.players.filter((player) =>
    input.activePlayerIds.has(player.playerId)
  );
  const players = input.saved?.players ?? copied ?? [];
  return {
    formation: input.saved?.formation ?? input.teamDefault,
    starterIds: idsByRole(players, "STARTER"),
    benchIds: idsByRole(players, "BENCH"),
  };
}

export type SubstitutionInput = {
  readonly minute: number;
  readonly playerOutId: string;
  readonly playerInId: string | null;
};

/** Last minute a change can be marked. Open play ends here. */
export const REGULATION_END_MINUTE = 90;

const MATCH_TAIL_MINUTES = FULL_MATCH_LENGTH_DEFAULT - REGULATION_END_MINUTE;

export type LineupMinutesInput = {
  readonly starterIds: readonly string[];
  readonly benchIds: readonly string[];
  readonly substitutions: readonly SubstitutionInput[];
};

function onePlayerMinutes(playerId: string, input: LineupMinutesInput): number {
  const starter = input.starterIds.includes(playerId);
  let entered: number | null = starter ? 0 : null;
  let exited: number | null = null;
  for (const change of input.substitutions) {
    if (change.playerInId === playerId && entered === null) {
      entered = change.minute;
    }
    if (
      change.playerOutId === playerId &&
      entered !== null &&
      exited === null
    ) {
      exited = change.minute;
    }
  }
  if (entered === null) {
    return 0;
  }
  const start = Math.min(entered, REGULATION_END_MINUTE);
  const leave = Math.min(
    exited ?? REGULATION_END_MINUTE,
    REGULATION_END_MINUTE
  );
  const open = Math.max(0, leave - start);
  const onAtWhistle = exited === null || exited > REGULATION_END_MINUTE;
  return open + (onAtWhistle ? MATCH_TAIL_MINUTES : 0);
}

/** Open play to minute 90, plus the fixed tail for anyone still on at that minute. */
export function minutesPlayedByPlayer(
  input: LineupMinutesInput
): Readonly<Record<string, number>> {
  const result: Record<string, number> = {};
  for (const playerId of [...input.starterIds, ...input.benchIds]) {
    result[playerId] = onePlayerMinutes(playerId, input);
  }
  return result;
}

export function fullMatchLength(): number {
  return FULL_MATCH_LENGTH_DEFAULT;
}

export type DaySessionMinutes = {
  readonly type: "MATCH" | "TRAINING" | "RECOVERY" | "OTHER";
  readonly sharedMinutes: number | null;
};

export type PlayerSessionMinutes = DaySessionMinutes & {
  readonly attendance: readonly {
    readonly playerId: string;
    readonly minutesPlayed: number | null;
  }[];
};

function countedSessions<Session extends DaySessionMinutes>(
  sessions: readonly Session[]
): readonly Session[] {
  const matches = sessions.filter((session) => session.type === "MATCH");
  return matches.length > 0 ? matches : sessions;
}

function teamSessionMinutes(session: DaySessionMinutes): number {
  if (session.type === "MATCH") {
    return fullMatchLength();
  }
  return session.sharedMinutes ?? SHARED_SESSION_MINUTES_DEFAULT;
}

export function teamDayMinutes(sessions: readonly DaySessionMinutes[]): number {
  return countedSessions(sessions).reduce(
    (sum, session) => sum + teamSessionMinutes(session),
    0
  );
}

export function playerDayMinutes(
  sessions: readonly PlayerSessionMinutes[],
  playerId: string
): number {
  return countedSessions(sessions).reduce((sum, session) => {
    const own = session.attendance.find((row) => row.playerId === playerId);
    return sum + (own?.minutesPlayed ?? teamSessionMinutes(session));
  }, 0);
}

export type BannerSession = {
  readonly cancelled: boolean;
  readonly type: DaySessionMinutes["type"];
  readonly sharedMinutes: number | null;
  readonly hasLineup: boolean;
};

export function shouldPromptMinutes(input: {
  readonly hour: number;
  readonly promptHour: number;
  readonly sessions: readonly BannerSession[];
}): boolean {
  if (input.hour < input.promptHour) {
    return false;
  }
  return input.sessions.some((session) => {
    if (session.cancelled) {
      return false;
    }
    if (session.type === "MATCH") {
      return !session.hasLineup;
    }
    return session.sharedMinutes === null;
  });
}
