export const DEFAULT_SHARED_MINUTES = 80;
export const UNLOGGED_MATCH_MINUTES = 95;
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

export type LineupMinutesInput = {
  readonly starterIds: readonly string[];
  readonly benchIds: readonly string[];
  readonly substitutions: readonly SubstitutionInput[];
  readonly stoppageFirst: number;
  readonly stoppageSecond: number;
  readonly extraTime: boolean;
  readonly stoppageExtraFirst: number;
  readonly stoppageExtraSecond: number;
};

const HALF_ENDS = [45, 90, 105, 120] as const;

function regulationEnd(extraTime: boolean): number {
  return extraTime ? 120 : 90;
}

function stoppageCredit(
  entered: number,
  exited: number | null,
  extraTime: boolean,
  stops: readonly number[]
): number {
  let extra = 0;
  for (const [index, halfEnd] of HALF_ENDS.entries()) {
    if (!extraTime && halfEnd > 90) {
      continue;
    }
    if (entered < halfEnd && (exited === null || exited > halfEnd)) {
      extra += stops[index] ?? 0;
    }
  }
  return extra;
}

function onePlayerMinutes(
  playerId: string,
  input: LineupMinutesInput,
  end: number
): number {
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
  const leave = exited ?? end;
  const open = Math.max(0, Math.min(leave, end) - Math.min(entered, end));
  return (
    open +
    stoppageCredit(entered, exited, input.extraTime, creditedStoppage(input))
  );
}

/**
 * With nothing marked in either regulation half, the second half takes the
 * stoppage that brings a match to its default length.
 */
function creditedStoppage(input: LineupMinutesInput): readonly number[] {
  const unmarked = input.stoppageFirst === 0 && input.stoppageSecond === 0;
  return [
    input.stoppageFirst,
    unmarked ? UNLOGGED_MATCH_MINUTES - 90 : input.stoppageSecond,
    input.extraTime ? input.stoppageExtraFirst : 0,
    input.extraTime ? input.stoppageExtraSecond : 0,
  ];
}

/** Open-play minutes plus stoppage for players still on at each whistle. */
export function minutesPlayedByPlayer(
  input: LineupMinutesInput
): Readonly<Record<string, number>> {
  const end = regulationEnd(input.extraTime);
  const result: Record<string, number> = {};
  for (const playerId of [...input.starterIds, ...input.benchIds]) {
    result[playerId] = onePlayerMinutes(playerId, input, end);
  }
  return result;
}

export function fullMatchLength(input: LineupMinutesInput): number {
  return creditedStoppage(input).reduce(
    (total, minutes) => total + minutes,
    regulationEnd(input.extraTime)
  );
}

export type DaySessionMinutes = {
  readonly type: "MATCH" | "TRAINING" | "RECOVERY" | "OTHER";
  readonly sharedMinutes: number | null;
  readonly fullMatchLength: number | null;
};

export function teamDayMinutes(sessions: readonly DaySessionMinutes[]): number {
  const matches = sessions.filter((session) => session.type === "MATCH");
  if (matches.length > 0) {
    return matches.reduce(
      (sum, session) =>
        sum + (session.fullMatchLength ?? UNLOGGED_MATCH_MINUTES),
      0
    );
  }
  return sessions.reduce(
    (sum, session) => sum + (session.sharedMinutes ?? DEFAULT_SHARED_MINUTES),
    0
  );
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
