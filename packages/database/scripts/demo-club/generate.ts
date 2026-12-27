/**
 * Pure, deterministic generator for the demo club's data. No Prisma, no clock,
 * no randomness beyond the injected seed: the same `now` and `seed` always give
 * the same plan. The CLI writes the plan; tests read it.
 */
import type { BodyRegionCatalogId } from "../../body-region-catalog";
import { DEMO_TIMEZONE, mulberry32 } from "../../demo-team-plan";
import type {
  AttendanceStatus,
  Formation,
  InjurySeverity,
  PlayingPosition,
} from "../../generated/client";
import { addCivilDays, toCivilDateString } from "../../recoverable-streak";
import {
  FULL_MATCH_LENGTH_DEFAULT,
  SHARED_SESSION_MINUTES_DEFAULT,
} from "../../session-minutes";

export const DEMO_GENERATOR_SEED = 20_261_214;
export const DEMO_WEEKS = 7;

const MINUTE_MS = 60_000;
const REGULATION_END_MINUTE = 90;

export type DemoPlayer = {
  readonly name: string;
  readonly position: PlayingPosition;
  readonly shirtNumber: number;
  readonly dateOfBirth: string;
  /** Rarely fills forms, to give the staff views something to chase. */
  readonly flaky: boolean;
};

type RosterRow = readonly [
  name: string,
  position: PlayingPosition,
  shirtNumber: number,
  dateOfBirth: string,
  flaky?: boolean,
];

const ROSTER_ROWS: readonly RosterRow[] = [
  ["Álvaro Quintanar Vela", "POR", 1, "1998-03-14"],
  ["Mateo Brea Salgado", "POR", 13, "2001-09-02"],
  ["Hugo Castañer Lobo", "DFC", 4, "1997-11-21"],
  ["Iván Roldán Pardo", "DFC", 5, "1999-05-30"],
  ["Sergio Arévalo Núñez", "DFC", 15, "2000-01-08", true],
  ["Lucas Ferrán Oyarzun", "DFC", 12, "2002-07-19"],
  ["Dani Vallejo Cuesta", "LD", 2, "2000-04-25"],
  ["Pablo Estévez Mora", "LI", 3, "1999-12-11"],
  ["Rubén Camacho Ibarra", "MCD", 6, "1996-08-03"],
  ["Adrián Sotomayor Lara", "MC", 8, "1998-10-17"],
  ["Jaime Terrón Vidal", "MC", 14, "2003-02-26", true],
  ["Nacho Orduña Salas", "MC", 18, "2001-06-09"],
  ["Carlos Belmonte Rey", "MCO", 10, "1997-03-28"],
  ["Marcos Ledesma Cruz", "ED", 7, "2000-09-14"],
  ["Eneko Altuna Gil", "ED", 17, "2004-01-23"],
  ["Gonzalo Tejada Frías", "EI", 11, "1999-07-06"],
  ["Óscar Mirallas Peña", "EI", 19, "2002-11-15", true],
  ["Víctor Cañete Aranda", "DC", 9, "1998-02-12"],
  ["Samuel Ibáñez Dueñas", "DC", 20, "2003-05-05"],
  ["Bruno Haro Sevilla", "DC", 21, "2004-08-29"],
];

const ROSTER: readonly DemoPlayer[] = ROSTER_ROWS.map(
  ([name, position, shirtNumber, dateOfBirth, flaky = false]) => ({
    name,
    position,
    shirtNumber,
    dateOfBirth,
    flaky,
  })
);

const RIVALS = [
  "CD Alborán",
  "Atlético Rivera",
  "UD Sierra Norte",
  "Real Valdemoro B",
  "CF Marisma",
  "Racing Pinares",
  "SD Costa Brava Sur",
  "AD Torrelaguna",
] as const;

const LOCATIONS = {
  training: "Ciudad Deportiva Demo, campo 2",
  home: "Estadio Municipal Demo",
} as const;

export type DemoCheckInKind = "MD+1" | "MD-4" | "MD-3" | "MD-2" | "MATCH";

type TrainingDay = {
  readonly title: "MD+1" | "MD-4" | "MD-3" | "MD-2";
  readonly description: string;
  readonly startHour: number;
};

/** Weekly microcycle around a Sunday match. Titles follow the app's MD naming. */
const TRAINING_BY_WEEKDAY: Readonly<Partial<Record<number, TrainingDay>>> = {
  1: { title: "MD+1", description: "Recuperación pasiva", startHour: 18 },
  3: { title: "MD-4", description: "Fuerza (tensión)", startHour: 19 },
  4: { title: "MD-3", description: "Resistencia (duración)", startHour: 19 },
  5: { title: "MD-2", description: "Velocidad", startHour: 19 },
};
const MATCH_WEEKDAY = 0;
const MATCH_START_HOUR = 12;
const MATCH_FORMATIONS: readonly Formation[] = [
  "F_4_3_3",
  "F_4_3_3",
  "F_4_4_2",
];

type OutfieldLines = readonly number[];
const LINES: Readonly<Partial<Record<Formation, OutfieldLines>>> = {
  F_4_3_3: [4, 3, 3],
  F_4_4_2: [4, 4, 2],
};
const LINE_POSITIONS: readonly (readonly PlayingPosition[])[] = [
  ["DFC", "LD", "LI"],
  ["MCD", "MC", "MCO"],
  ["ED", "EI", "DC"],
];

export type DemoWellness = {
  readonly recovery: number;
  readonly energy: number;
  readonly soreness: number;
  readonly sleepHours: number;
  readonly sleepQuality: number;
};

export type DemoCheckIn = {
  readonly playerIndex: number;
  readonly pre: { readonly at: Date; readonly wellness: DemoWellness } | null;
  readonly post: { readonly at: Date; readonly rpe: number } | null;
};

export type DemoAttendance = {
  readonly playerIndex: number;
  readonly status: AttendanceStatus;
  readonly minutesPlayed: number | null;
  readonly notes: string | null;
  readonly markedAt: Date;
};

export type DemoSubstitution = {
  readonly minute: number;
  readonly outIndex: number;
  readonly inIndex: number;
};

export type DemoLineup = {
  readonly formation: Formation;
  readonly starterIndexes: readonly number[];
  readonly benchIndexes: readonly number[];
  readonly substitutions: readonly DemoSubstitution[];
};

export type DemoSession = {
  readonly date: string;
  readonly type: "TRAINING" | "MATCH";
  readonly checkInKind: DemoCheckInKind;
  readonly title: string;
  readonly description: string | null;
  readonly location: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly durationMinutes: number | null;
  readonly sharedMinutes: number | null;
  readonly lineup: DemoLineup | null;
  readonly attendance: readonly DemoAttendance[];
  readonly checkIns: readonly DemoCheckIn[];
};

export type DemoInjury = {
  readonly playerIndex: number;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly expectedReturnDate: string | null;
  readonly cause: string;
  readonly severity: InjurySeverity;
  readonly regionIds: readonly BodyRegionCatalogId[];
  readonly regionDetail: string;
  readonly staffNotes: string;
};

export type DemoSeason = {
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly preSeasonEnd: string;
};

export type DemoClubPlan = {
  readonly today: string;
  readonly season: DemoSeason;
  readonly players: readonly (DemoPlayer & {
    readonly status: "AVAILABLE" | "INJURED";
  })[];
  readonly injuries: readonly DemoInjury[];
  readonly sessions: readonly DemoSession[];
};

export type DemoPlanSummary = {
  readonly players: number;
  readonly trainings: number;
  readonly matches: number;
  readonly lineups: number;
  readonly substitutions: number;
  readonly attendance: number;
  readonly preSubmissions: number;
  readonly postSubmissions: number;
  readonly formAnswers: number;
  readonly dailyEntries: number;
  readonly injuries: number;
};

export type DemoPlanInput = {
  readonly now: Date;
  readonly seed?: number;
  readonly weeks?: number;
};

type InjurySpec = {
  readonly playerName: string;
  readonly startDaysAgo: number;
  readonly lengthDays: number | null;
  readonly expectedInDays: number | null;
  readonly cause: string;
  readonly severity: InjurySeverity;
  readonly regionIds: readonly BodyRegionCatalogId[];
  readonly regionDetail: string;
  readonly staffNotes: string;
};

const INJURY_SPECS: readonly InjurySpec[] = [
  {
    playerName: "Lucas Ferrán Oyarzun",
    startDaysAgo: 36,
    lengthDays: 15,
    expectedInDays: null,
    cause: "Sobrecarga en el isquiotibial durante un esprint",
    severity: "MODERATE",
    regionIds: ["THIGH_BACK_R"],
    regionDetail: "Isquiotibial derecho",
    staffNotes: "Alta tras readaptación progresiva.",
  },
  {
    playerName: "Gonzalo Tejada Frías",
    startDaysAgo: 24,
    lengthDays: 12,
    expectedInDays: null,
    cause: "Esguince leve de tobillo en un partido",
    severity: "MINOR",
    regionIds: ["ANKLE_L"],
    regionDetail: "Ligamento lateral externo",
    staffNotes: "Trabajo en piscina y propiocepción.",
  },
  {
    playerName: "Marcos Ledesma Cruz",
    startDaysAgo: 9,
    lengthDays: null,
    expectedInDays: 12,
    cause: "Molestia en la rodilla tras un choque",
    severity: "MODERATE",
    regionIds: ["KNEE_R"],
    regionDetail: "Rodilla derecha, cara interna",
    staffNotes: "Pendiente de revisión. Sin carga de impacto.",
  },
];

function indexOfPlayer(name: string): number {
  const index = ROSTER.findIndex((player) => player.name === name);
  if (index < 0) {
    throw new Error(`Unknown demo player: ${name}`);
  }
  return index;
}

function zoneOffsetMs(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: DEMO_TIMEZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const read = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(
    read("year"),
    read("month") - 1,
    read("day"),
    read("hour"),
    read("minute"),
    read("second")
  );
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** The instant of a Madrid wall-clock time, correct on both sides of DST. */
export function madridInstant(iso: string, hour: number, minute: number): Date {
  const [year = 0, month = 1, day = 1] = iso.split("-").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const first = wall - zoneOffsetMs(new Date(wall));
  return new Date(wall - zoneOffsetMs(new Date(first)));
}

function weekday(iso: string): number {
  return new Date(`${iso}T12:00:00.000Z`).getUTCDay();
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function seasonFor(today: string): DemoSeason {
  const [yearText = "0", monthText = "1"] = today.split("-");
  const year = Number(yearText);
  const startYear = Number(monthText) >= 7 ? year : year - 1;
  return {
    name: `${startYear}/${startYear + 1}`,
    startDate: `${startYear}-07-01`,
    endDate: `${startYear + 1}-06-30`,
    preSeasonEnd: `${startYear}-08-31`,
  };
}

type Rng = () => number;

function between(rand: Rng, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1));
}

function shuffled<T>(rand: Rng, items: readonly T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rand() * (index + 1));
    const held = copy[index] as T;
    copy[index] = copy[swap] as T;
    copy[swap] = held;
  }
  return copy;
}

/** Mirrors the app's minutes derivation: open play to 90, plus the fixed tail. */
function minutesOf(
  playerIndex: number,
  lineup: Pick<DemoLineup, "starterIndexes" | "substitutions">
): number {
  let entered: number | null = lineup.starterIndexes.includes(playerIndex)
    ? 0
    : null;
  let exited: number | null = null;
  for (const change of lineup.substitutions) {
    if (change.inIndex === playerIndex && entered === null) {
      entered = change.minute;
    }
    if (
      change.outIndex === playerIndex &&
      entered !== null &&
      exited === null
    ) {
      exited = change.minute;
    }
  }
  if (entered === null) {
    return 0;
  }
  const open = Math.max(0, (exited ?? REGULATION_END_MINUTE) - entered);
  const tail = FULL_MATCH_LENGTH_DEFAULT - REGULATION_END_MINUTE;
  return open + (exited === null ? tail : 0);
}

function pickStarters(
  rand: Rng,
  formation: Formation,
  available: readonly number[]
): number[] {
  const lines = LINES[formation] ?? [4, 3, 3];
  const taken = new Set<number>();
  const starters: number[] = [];
  const take = (pool: readonly PlayingPosition[], count: number): void => {
    const candidates = shuffled(
      rand,
      available.filter(
        (index) =>
          !taken.has(index) &&
          pool.includes((ROSTER[index] as DemoPlayer).position)
      )
    );
    const fallback = shuffled(
      rand,
      available.filter(
        (index) => !(taken.has(index) || candidates.includes(index))
      )
    );
    for (const index of [...candidates, ...fallback].slice(0, count)) {
      taken.add(index);
      starters.push(index);
    }
  };
  take(["POR"], 1);
  lines.forEach((count, line) => {
    take(LINE_POSITIONS[line] ?? [], count);
  });
  return starters;
}

function planLineup(
  rand: Rng,
  formation: Formation,
  available: readonly number[]
): DemoLineup {
  const starterIndexes = pickStarters(rand, formation, available);
  const rest = available.filter((index) => !starterIndexes.includes(index));
  const keeper = rest.find(
    (index) => (ROSTER[index] as DemoPlayer).position === "POR"
  );
  const outfield = shuffled(
    rand,
    rest.filter((index) => index !== keeper)
  );
  const benchIndexes = [
    ...(keeper === undefined ? [] : [keeper]),
    ...outfield,
  ].slice(0, 7);
  const subCount = Math.min(3, benchIndexes.filter((i) => i !== keeper).length);
  const outs = shuffled(
    rand,
    starterIndexes.filter(
      (index) => (ROSTER[index] as DemoPlayer).position !== "POR"
    )
  ).slice(0, subCount);
  const ins = benchIndexes
    .filter((index) => index !== keeper)
    .slice(0, subCount);
  const minutes = shuffled(rand, [58, 63, 67, 72, 76, 81]).slice(0, subCount);
  minutes.sort((a, b) => a - b);
  const substitutions = outs.map((outIndex, order) => ({
    minute: minutes[order] as number,
    outIndex,
    inIndex: ins[order] as number,
  }));
  return { formation, starterIndexes, benchIndexes, substitutions };
}

type Profile = {
  readonly recovery: readonly [number, number];
  readonly energy: readonly [number, number];
  readonly soreness: readonly [number, number];
  readonly rpe: readonly [number, number];
};

const PROFILES: Readonly<Record<DemoCheckInKind, Profile>> = {
  "MD+1": {
    recovery: [3, 6],
    energy: [2, 3],
    soreness: [3, 4],
    rpe: [2, 4],
  },
  "MD-4": {
    recovery: [5, 8],
    energy: [3, 4],
    soreness: [2, 3],
    rpe: [6, 8],
  },
  "MD-3": {
    recovery: [5, 8],
    energy: [3, 4],
    soreness: [2, 3],
    rpe: [6, 8],
  },
  "MD-2": {
    recovery: [6, 9],
    energy: [3, 5],
    soreness: [1, 2],
    rpe: [3, 5],
  },
  MATCH: {
    recovery: [7, 9],
    energy: [4, 5],
    soreness: [1, 2],
    rpe: [7, 9],
  },
};

function wellnessFor(
  rand: Rng,
  kind: DemoCheckInKind,
  player: DemoPlayer
): DemoWellness {
  const profile = PROFILES[kind];
  const tired = player.flaky ? -1 : 0;
  const recovery = clamp(
    between(rand, ...profile.recovery) + tired + between(rand, -1, 1),
    0,
    10
  );
  const sorenessRoll = rand() < 0.02 ? 5 : between(rand, ...profile.soreness);
  const sleepHours = clamp(
    6 + Math.floor(rand() * 7) / 2 + (kind === "MATCH" ? 1 : 0),
    5,
    9.5
  );
  return {
    recovery,
    energy: clamp(between(rand, ...profile.energy) + tired, 1, 5),
    soreness: clamp(sorenessRoll, 1, 5),
    sleepHours,
    sleepQuality: clamp(
      Math.round(sleepHours / 2) - 1 + between(rand, 0, 1),
      1,
      5
    ),
  };
}

function rpeFor(rand: Rng, kind: DemoCheckInKind, minutes: number): number {
  const base = between(rand, ...PROFILES[kind].rpe);
  if (kind === "MATCH" && minutes < 30) {
    return clamp(base - 3, 3, 6);
  }
  return clamp(base, 0, 10);
}

type SessionDraft = {
  readonly date: string;
  readonly kind: DemoCheckInKind;
  readonly startsAt: Date;
  readonly endsAt: Date;
};

function buildCheckIn(
  rand: Rng,
  session: SessionDraft,
  who: {
    readonly playerIndex: number;
    readonly attended: boolean;
    readonly minutes: number;
  }
): DemoCheckIn | null {
  const { playerIndex, attended, minutes } = who;
  const player = ROSTER[playerIndex] as DemoPlayer;
  const fillsPre = rand() < (player.flaky ? 0.55 : 0.94);
  const fillsPost =
    attended && minutes > 0 && rand() < (player.flaky ? 0.6 : 0.92);
  if (!(fillsPre || fillsPost)) {
    return null;
  }
  return {
    playerIndex,
    pre: fillsPre
      ? {
          at: new Date(
            session.startsAt.getTime() - between(rand, 45, 150) * MINUTE_MS
          ),
          wellness: wellnessFor(rand, session.kind, player),
        }
      : null,
    post: fillsPost
      ? {
          at: new Date(
            session.endsAt.getTime() + between(rand, 5, 70) * MINUTE_MS
          ),
          rpe: rpeFor(rand, session.kind, minutes),
        }
      : null,
  };
}

function trainingAttendance(
  rand: Rng,
  session: SessionDraft,
  playerIndex: number,
  injured: boolean
): DemoAttendance {
  const markedAt = new Date(session.startsAt.getTime() + 20 * MINUTE_MS);
  if (injured) {
    return {
      playerIndex,
      status: "EXCUSED",
      minutesPlayed: null,
      notes: "Lesionado",
      markedAt,
    };
  }
  const roll = rand();
  let status: AttendanceStatus = "PRESENT";
  if (roll > 0.97) {
    status = "EXCUSED";
  } else if (roll > 0.93) {
    status = "ABSENT";
  } else if (roll > 0.88) {
    status = "LATE";
  }
  return { playerIndex, status, minutesPlayed: null, notes: null, markedAt };
}

function matchAttendance(
  session: SessionDraft,
  lineup: DemoLineup,
  playerIndex: number,
  injured: boolean
): DemoAttendance {
  const markedAt = new Date(session.startsAt.getTime() + 20 * MINUTE_MS);
  if (injured) {
    return {
      playerIndex,
      status: "EXCUSED",
      minutesPlayed: null,
      notes: "Lesionado",
      markedAt,
    };
  }
  const called =
    lineup.starterIndexes.includes(playerIndex) ||
    lineup.benchIndexes.includes(playerIndex);
  if (!called) {
    return {
      playerIndex,
      status: "ABSENT",
      minutesPlayed: 0,
      notes: "No convocado",
      markedAt,
    };
  }
  return {
    playerIndex,
    status: "PRESENT",
    minutesPlayed: minutesOf(playerIndex, lineup),
    notes: null,
    markedAt,
  };
}

function buildInjuries(today: string): DemoInjury[] {
  return INJURY_SPECS.map((spec) => {
    const startDate = addCivilDays(today, -spec.startDaysAgo);
    return {
      playerIndex: indexOfPlayer(spec.playerName),
      startDate,
      endDate:
        spec.lengthDays === null
          ? null
          : addCivilDays(startDate, spec.lengthDays),
      expectedReturnDate:
        spec.expectedInDays === null
          ? null
          : addCivilDays(today, spec.expectedInDays),
      cause: spec.cause,
      severity: spec.severity,
      regionIds: spec.regionIds,
      regionDetail: spec.regionDetail,
      staffNotes: spec.staffNotes,
    };
  });
}

function injuredOn(
  injuries: readonly DemoInjury[],
  playerIndex: number,
  date: string
): boolean {
  return injuries.some(
    (injury) =>
      injury.playerIndex === playerIndex &&
      injury.startDate <= date &&
      (injury.endDate === null || date <= injury.endDate)
  );
}

function trainingMinutes(rand: Rng): number {
  const choices = [70, 75, SHARED_SESSION_MINUTES_DEFAULT, 85, 90];
  return choices[between(rand, 0, choices.length - 1)] as number;
}

function buildSession(input: {
  rand: Rng;
  date: string;
  injuries: readonly DemoInjury[];
  matchNumber: number;
}): DemoSession | null {
  const { rand, date, injuries } = input;
  const day = weekday(date);
  const training = TRAINING_BY_WEEKDAY[day];
  const isMatch = day === MATCH_WEEKDAY;
  if (!(training || isMatch)) {
    return null;
  }
  const minutes = isMatch ? FULL_MATCH_LENGTH_DEFAULT : trainingMinutes(rand);
  const startsAt = madridInstant(
    date,
    isMatch ? MATCH_START_HOUR : (training as TrainingDay).startHour,
    0
  );
  const draft: SessionDraft = {
    date,
    kind: isMatch ? "MATCH" : (training as TrainingDay).title,
    startsAt,
    endsAt: new Date(startsAt.getTime() + minutes * MINUTE_MS),
  };
  const everyone = ROSTER.map((_, index) => index);
  const available = everyone.filter(
    (index) => !injuredOn(injuries, index, date)
  );
  const lineup = isMatch
    ? planLineup(
        rand,
        MATCH_FORMATIONS[
          input.matchNumber % MATCH_FORMATIONS.length
        ] as Formation,
        available
      )
    : null;

  const attendance = everyone.map((index) => {
    const injured = !available.includes(index);
    return lineup
      ? matchAttendance(draft, lineup, index, injured)
      : trainingAttendance(rand, draft, index, injured);
  });
  const checkIns: DemoCheckIn[] = [];
  for (const row of attendance) {
    if (row.status === "EXCUSED") {
      continue;
    }
    const attended = row.status === "PRESENT" || row.status === "LATE";
    const played = lineup ? (row.minutesPlayed ?? 0) : minutes;
    const checkIn = buildCheckIn(rand, draft, {
      playerIndex: row.playerIndex,
      attended,
      minutes: played,
    });
    if (checkIn) {
      checkIns.push(checkIn);
    }
  }

  return {
    date,
    type: isMatch ? "MATCH" : "TRAINING",
    checkInKind: draft.kind,
    title: isMatch
      ? `Jornada ${input.matchNumber + 1}: ${RIVALS[input.matchNumber % RIVALS.length]}`
      : (training as TrainingDay).title,
    description: isMatch ? null : (training as TrainingDay).description,
    location: isMatch ? LOCATIONS.home : LOCATIONS.training,
    startsAt: draft.startsAt,
    endsAt: draft.endsAt,
    durationMinutes: isMatch ? null : minutes,
    sharedMinutes: isMatch ? null : minutes,
    lineup,
    attendance,
    checkIns,
  };
}

export function generateDemoClub(input: DemoPlanInput): DemoClubPlan {
  const rand = mulberry32(input.seed ?? DEMO_GENERATOR_SEED);
  const weeks = input.weeks ?? DEMO_WEEKS;
  const today = toCivilDateString(input.now, DEMO_TIMEZONE);
  const injuries = buildInjuries(today);

  const sessions: DemoSession[] = [];
  let matchNumber = 0;
  const first = addCivilDays(today, -(weeks * 7 - 1));
  for (let date = first; date <= today; date = addCivilDays(date, 1)) {
    const session = buildSession({ rand, date, injuries, matchNumber });
    // A session still to be played, or in progress, is not history yet.
    if (!session || session.endsAt.getTime() > input.now.getTime()) {
      continue;
    }
    if (session.type === "MATCH") {
      matchNumber += 1;
    }
    sessions.push(session);
  }

  return {
    today,
    season: seasonFor(today),
    players: ROSTER.map((player, index) => ({
      ...player,
      status: injuredOn(injuries, index, today) ? "INJURED" : "AVAILABLE",
    })),
    injuries,
    sessions,
  };
}

export function summarizeDemoClub(plan: DemoClubPlan): DemoPlanSummary {
  let preSubmissions = 0;
  let postSubmissions = 0;
  let dailyEntries = 0;
  let attendance = 0;
  let lineups = 0;
  let substitutions = 0;
  for (const session of plan.sessions) {
    attendance += session.attendance.length;
    dailyEntries += session.checkIns.length;
    for (const checkIn of session.checkIns) {
      preSubmissions += checkIn.pre ? 1 : 0;
      postSubmissions += checkIn.post ? 1 : 0;
    }
    if (session.lineup) {
      lineups += 1;
      substitutions += session.lineup.substitutions.length;
    }
  }
  return {
    players: plan.players.length,
    trainings: plan.sessions.filter((s) => s.type === "TRAINING").length,
    matches: plan.sessions.filter((s) => s.type === "MATCH").length,
    lineups,
    substitutions,
    attendance,
    preSubmissions,
    postSubmissions,
    // Wellness has five questions, RPE has one.
    formAnswers: preSubmissions * 5 + postSubmissions,
    dailyEntries,
    injuries: plan.injuries.length,
  };
}
