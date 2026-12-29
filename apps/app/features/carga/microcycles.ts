import {
  addCivilDays,
  civilDaysBetween,
} from "@repo/database/recoverable-streak";
import {
  FULL_MATCH_LENGTH_DEFAULT,
  SHARED_SESSION_MINUTES_DEFAULT,
} from "@repo/database/session-minutes";
import { isTrainedRpe } from "@repo/database/trained-rpe";

const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"] as const;

const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

export type DayColumn = {
  readonly key: string;
  readonly weekday: string;
  readonly dateLabel: string;
  /** Null on a Monday–Sunday week with no match. */
  readonly matchDay: string | null;
  readonly minutes: number;
  readonly teamLoad: number;
  readonly acute: number;
  readonly chronic: number;
  readonly ac: number;
};

export type Microcycle = {
  readonly index: number;
  readonly days: readonly DayColumn[];
  /** Sum of each day's mean team load across this Monday–Sunday week. */
  readonly loadSum: number;
};

export type PlayerRow = {
  readonly id: string;
  readonly name: string;
  readonly shirtNumber: number | null;
  /** Reported RPE (0–10). Null when the player did not report that day. */
  readonly rpe: readonly (number | null)[];
  readonly minutes: readonly (number | null)[];
};

export type MicrocycleSheet = {
  readonly microcycles: readonly Microcycle[];
  readonly days: readonly DayColumn[];
  readonly players: readonly PlayerRow[];
};

export type MicrocyclePlayerInput = {
  readonly id: string;
  readonly name: string;
  readonly shirtNumber: number | null;
  /** Reported RPE keyed by civil date (YYYY-MM-DD). Missing key means no report. */
  readonly rpeByDate: Readonly<Record<string, number>>;
  readonly minutesByDate?: Readonly<Record<string, number>>;
};

export type MicrocycleSheetInput = {
  readonly seasonStart: string;
  readonly seasonEnd: string;
  /** Civil dates of MATCH sessions. */
  readonly matchDates: readonly string[];
  /** Civil dates with at least one non-cancelled session, including matches. */
  readonly sessionDates: readonly string[];
  readonly players: readonly MicrocyclePlayerInput[];
  readonly minutesByDate?: Readonly<Record<string, number>>;
};

function utcNoon(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00.000Z`);
}

/** Monday = 0 … Sunday = 6. */
function weekdayIndex(isoDate: string): number {
  const day = utcNoon(isoDate).getUTCDay();
  return day === 0 ? 6 : day - 1;
}

function mondayOf(isoDate: string): string {
  return addCivilDays(isoDate, -weekdayIndex(isoDate));
}

function sundayOf(isoDate: string): string {
  return addCivilDays(mondayOf(isoDate), 6);
}

function dateLabel(isoDate: string): string {
  const date = utcNoon(isoDate);
  const month = MONTHS[date.getUTCMonth()] ?? "";
  return `${date.getUTCDate()} ${month}`;
}

export type MicrocycleStatus = "pasado" | "en-curso" | "futuro";

/** Where a Monday–Sunday block sits relative to today. */
export function microcycleStatus(
  microcycle: { readonly days: readonly { readonly key: string }[] },
  today: string
): MicrocycleStatus {
  const first = microcycle.days[0];
  const last = microcycle.days.at(-1);
  if (first && first.key > today) {
    return "futuro";
  }
  if (last && last.key < today) {
    return "pasado";
  }
  return "en-curso";
}

export function openingMicrocycle(
  microcycles: readonly Microcycle[],
  today: string
): Microcycle | undefined {
  return (
    microcycles.find(
      (microcycle) => microcycleStatus(microcycle, today) === "en-curso"
    ) ??
    [...microcycles]
      .reverse()
      .find((microcycle) => microcycleStatus(microcycle, today) === "pasado") ??
    microcycles[0]
  );
}

function listDays(startMonday: string, endSunday: string): string[] {
  const days: string[] = [];
  let cursor = startMonday;
  while (cursor <= endSunday) {
    days.push(cursor);
    cursor = addCivilDays(cursor, 1);
  }
  return days;
}

/**
 * Labels only on a Monday–Sunday week that contains a match.
 * The day after a match is MD+1. Other days count down to the next match
 * in that week, or count up after the week's last match.
 */
export function matchDayLabel(
  isoDate: string,
  weekDates: readonly string[],
  matchDates: ReadonlySet<string>
): string | null {
  const weekMatches = weekDates.filter((day) => matchDates.has(day));
  if (weekMatches.length === 0) {
    return null;
  }
  if (matchDates.has(isoDate)) {
    return "MD";
  }
  if (matchDates.has(addCivilDays(isoDate, -1))) {
    return "MD+1";
  }
  const next = weekMatches.find((day) => day > isoDate);
  if (next) {
    return `MD-${civilDaysBetween(isoDate, next)}`;
  }
  const previous = [...weekMatches].reverse().find((day) => day < isoDate);
  if (!previous) {
    return null;
  }
  return `MD+${civilDaysBetween(previous, isoDate)}`;
}

function dayMinutes(
  date: string,
  sessions: ReadonlySet<string>,
  matches: ReadonlySet<string>,
  minutesByDate: Readonly<Record<string, number>> | undefined
): number {
  const logged = minutesByDate?.[date];
  if (logged !== undefined) {
    return logged;
  }
  if (matches.has(date)) {
    return FULL_MATCH_LENGTH_DEFAULT;
  }
  if (sessions.has(date)) {
    return SHARED_SESSION_MINUTES_DEFAULT;
  }
  return 0;
}

function mean(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function buildMicrocycleSheet(
  input: MicrocycleSheetInput
): MicrocycleSheet {
  if (input.seasonStart > input.seasonEnd) {
    return { microcycles: [], days: [], players: [] };
  }

  const dates = listDays(
    mondayOf(input.seasonStart),
    sundayOf(input.seasonEnd)
  );
  const matches = new Set(input.matchDates);
  const sessions = new Set(input.sessionDates);
  const weeks: string[][] = [];
  for (let index = 0; index < dates.length; index += 7) {
    weeks.push(dates.slice(index, index + 7));
  }

  const teamMinutes = dates.map((date) =>
    dayMinutes(date, sessions, matches, input.minutesByDate)
  );

  const players: PlayerRow[] = input.players.map((player) => ({
    id: player.id,
    name: player.name,
    shirtNumber: player.shirtNumber,
    rpe: dates.map((date) => player.rpeByDate[date] ?? null),
    minutes: dates.map((date, dayIndex) => {
      const shared = teamMinutes[dayIndex] ?? 0;
      return player.minutesByDate?.[date] ?? (shared > 0 ? shared : null);
    }),
  }));

  const teamLoads = dates.map((date, dayIndex) => {
    const reported = input.players.flatMap((player) => {
      const rpe = player.rpeByDate[date];
      if (!isTrainedRpe(rpe)) {
        return [];
      }
      return [Math.round(rpe * (teamMinutes[dayIndex] ?? 0))];
    });
    return Math.round(mean(reported));
  });

  const days: DayColumn[] = [];
  let acuteWindow: number[] = [];
  let chronicWindow: number[] = [];

  dates.forEach((date, index) => {
    const week = weeks[Math.floor(index / 7)] ?? [];
    const teamLoad = teamLoads[index] ?? 0;
    acuteWindow = [...acuteWindow, teamLoad].slice(-7);
    chronicWindow = [...chronicWindow, teamLoad].slice(-28);
    const acute = mean(acuteWindow);
    const chronic = mean(chronicWindow);
    days.push({
      key: date,
      weekday: WEEKDAYS[weekdayIndex(date)] ?? "",
      dateLabel: dateLabel(date),
      matchDay: matchDayLabel(date, week, matches),
      minutes: teamMinutes[index] ?? 0,
      teamLoad,
      acute: Math.round(acute),
      chronic: Math.round(chronic),
      ac: chronic === 0 ? 0 : Number((acute / chronic).toFixed(2)),
    });
  });

  return {
    microcycles: weeks.map((week, index) => {
      const weekDays = days.slice(index * 7, index * 7 + week.length);
      return {
        index: index + 1,
        days: weekDays,
        loadSum: weekDays.reduce((sum, day) => sum + day.teamLoad, 0),
      };
    }),
    days,
    players,
  };
}
