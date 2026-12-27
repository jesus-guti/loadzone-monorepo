import type { TeamSessionStatus, TeamSessionType } from "@repo/database";
import {
  compareCivilDates,
  toCivilDateString,
} from "@repo/database/recoverable-streak";

/** One stored attendance row, plus the session facts the season total needs. */
export type SeasonMatchMinuteRow = {
  readonly playerId: string;
  readonly minutesPlayed: number | null;
  readonly sessionType: TeamSessionType;
  readonly sessionStatus: TeamSessionStatus;
  readonly startsAt: Date;
};

/** Active season as civil dates. Session days use `timeZone`. */
export type SeasonWindow = {
  readonly startDate: string;
  readonly endDate: string;
  readonly timeZone: string;
};

/** Stored match minutes in the season. A player with none is 0. `season` null yields 0. */
export function totalMatchMinutesByPlayer(
  playerIds: readonly string[],
  rows: readonly SeasonMatchMinuteRow[],
  season: SeasonWindow | null
): Readonly<Record<string, number>> {
  const totals: Record<string, number> = {};
  for (const playerId of playerIds) {
    totals[playerId] = 0;
  }
  if (season === null) {
    return totals;
  }
  for (const row of rows) {
    const current = totals[row.playerId];
    if (current === undefined) {
      continue;
    }
    totals[row.playerId] = current + qualifyingMinutes(row, season);
  }
  return totals;
}

function qualifyingMinutes(
  row: SeasonMatchMinuteRow,
  season: SeasonWindow
): number {
  switch (row.sessionType) {
    case "MATCH":
      break;
    case "TRAINING":
    case "RECOVERY":
    case "OTHER":
      return 0;
    default: {
      const unreachable: never = row.sessionType;
      return unreachable;
    }
  }
  switch (row.sessionStatus) {
    case "CANCELLED":
      return 0;
    case "SCHEDULED":
    case "COMPLETED":
      break;
    default: {
      const unreachable: never = row.sessionStatus;
      return unreachable;
    }
  }
  if (row.minutesPlayed === null) {
    return 0;
  }
  const day = toCivilDateString(row.startsAt, season.timeZone);
  if (
    compareCivilDates(day, season.startDate) < 0 ||
    compareCivilDates(day, season.endDate) > 0
  ) {
    return 0;
  }
  return row.minutesPlayed;
}

/** Most season match minutes first. Ties by name A→Z (Spanish collation). Missing totals count as 0. */
export function sortPlayersByMinutes<
  T extends { readonly id: string; readonly name: string },
>(
  players: readonly T[],
  minutesByPlayer: Readonly<Record<string, number>>
): T[] {
  return [...players].sort(
    (a, b) =>
      (minutesByPlayer[b.id] ?? 0) - (minutesByPlayer[a.id] ?? 0) ||
      a.name.localeCompare(b.name, "es")
  );
}
