/**
 * FIXTURE. Every person, club, number and date in this file is invented, and
 * none of it comes from the database. It feeds the real cromo, injury figure
 * and load sheet shown behind the sign-in form.
 */

import type { BodyRegionCatalogId } from "@repo/database/body-region-catalog";
import type { PlayingPosition } from "@repo/database/playing-position";
import {
  buildMicrocycleSheet,
  type MicrocycleSheet,
} from "@/features/carga/microcycles";
import { formatInjuryDateRangeEs } from "@/features/injuries/lib/injury-history-filters";

const CLUB = "CD Ejemplo";

/** Civil date the sheet opens on: a Wednesday, mid-season. */
export const FIXTURE_TODAY = "2026-10-14";

const SEASON_START = "2026-09-14";
const SEASON_END = "2026-11-01";

const MATCH_DATES = [
  "2026-09-19",
  "2026-09-26",
  "2026-10-03",
  "2026-10-10",
  "2026-10-17",
  "2026-10-24",
  "2026-10-31",
] as const;

/** Training Tuesday to Friday, match on Saturday. Minutes per weekday (Mon = 0). */
const SESSION_MINUTES = [0, 75, 80, 70, 45, 95, 0] as const;
const BASE_RPE = [0, 6, 7, 5, 3, 8, 0] as const;
const RPE_NUDGE = [-1, 0, 1, 0, -1, 1, 0, 2, -2, 0, 1, -1] as const;
const FIRST_DAY_MS = Date.UTC(2026, 8, 14);
const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;

const PLAYER_NAMES = [
  "Hugo Serra",
  "Iker Molina",
  "Dani Soler",
  "Leo Prats",
  "Álex Roca",
  "Marc Bosch",
  "Nico Gil",
  "Jon Tena",
  "Sergio Cano",
  "Oriol Vidal",
  "Pau Herrera",
  "Rubén Gallego",
] as const;

/** (player index, day offset from season start) pairs with no RPE reported. */
const MISSED_REPORTS = new Set([
  "3:30",
  "6:29",
  "6:30",
  "9:23",
  "10:30",
  "2:22",
  "8:16",
]);

function isoDay(offset: number): string {
  return new Date(FIRST_DAY_MS + offset * DAY_MS).toISOString().slice(0, 10);
}

function buildSheet(): MicrocycleSheet {
  const dayCount =
    Math.round((Date.parse(SEASON_END) - FIRST_DAY_MS) / DAY_MS) + 1;
  const minutesByDate: Record<string, number> = {};
  const sessionDates: string[] = [];
  for (let offset = 0; offset < dayCount; offset += 1) {
    const weekday = offset % WEEK_DAYS;
    const minutes = SESSION_MINUTES[weekday] ?? 0;
    if (minutes > 0) {
      sessionDates.push(isoDay(offset));
      minutesByDate[isoDay(offset)] = minutes;
    }
  }

  return buildMicrocycleSheet({
    seasonStart: SEASON_START,
    seasonEnd: SEASON_END,
    matchDates: [...MATCH_DATES],
    sessionDates,
    minutesByDate,
    players: PLAYER_NAMES.map((name, playerIndex) => {
      const rpeByDate: Record<string, number> = {};
      for (let offset = 0; offset < dayCount; offset += 1) {
        const base = BASE_RPE[offset % WEEK_DAYS] ?? 0;
        if (
          base === 0 ||
          isoDay(offset) > FIXTURE_TODAY ||
          MISSED_REPORTS.has(`${playerIndex}:${offset}`)
        ) {
          continue;
        }
        const nudge =
          RPE_NUDGE[(playerIndex * WEEK_DAYS + offset) % RPE_NUDGE.length] ?? 0;
        rpeByDate[isoDay(offset)] = Math.min(10, Math.max(1, base + nudge));
      }
      return { id: `fixture-${playerIndex}`, name, rpeByDate };
    }),
  });
}

type FixtureInjury = {
  readonly id: string;
  readonly cause: string;
  readonly regionIds: readonly BodyRegionCatalogId[];
  readonly regionLabels: readonly string[];
  readonly startDate: string;
  readonly endDate: string | null;
};

const INJURIES: readonly FixtureInjury[] = [
  {
    id: "open-quad",
    cause: "Sobrecarga de cuádriceps",
    regionIds: ["THIGH_FRONT_R"],
    regionLabels: ["Muslo anterior derecho"],
    startDate: "2026-10-09",
    endDate: null,
  },
  {
    id: "open-ankle",
    cause: "Esguince leve de tobillo",
    regionIds: ["ANKLE_L"],
    regionLabels: ["Tobillo izquierdo"],
    startDate: "2026-10-12",
    endDate: null,
  },
  {
    id: "closed-shin",
    cause: "Contusión en la espinilla",
    regionIds: ["SHIN_L"],
    regionLabels: ["Pierna anterior izquierda"],
    startDate: "2026-09-03",
    endDate: "2026-09-12",
  },
];

export const SIGN_IN_FIXTURE = {
  club: CLUB,
  today: FIXTURE_TODAY,
  sheet: buildSheet(),
  cromo: {
    streakCount: 34,
    imageUrl: "/sign-in/portrait-hugo-serra.webp",
    playerName: "Hugo Serra",
    playingPosition: "MC" satisfies PlayingPosition,
    teamName: CLUB,
    shirtNumber: 8,
    // Nine teammates, so Hugo ranks 2nd of 10 by streak.
    teammateStreaks: [47, 30, 21, 15, 12, 9, 4, 2, 0],
  },
  injuries: {
    playerName: "Hugo Serra",
    open: INJURIES.filter((injury) => injury.endDate === null).map(
      (injury) => ({
        ...injury,
        dateRange: formatInjuryDateRangeEs(injury.startDate, injury.endDate),
      })
    ),
    closed: INJURIES.filter((injury) => injury.endDate !== null).map(
      (injury) => ({
        ...injury,
        dateRange: formatInjuryDateRangeEs(injury.startDate, injury.endDate),
      })
    ),
  },
} as const;
