const PLUS_DAYS = 2;
const MINUS_DAYS = 4;

const TRAINING_DAY_COPY = {
  "MD+1": "Recuperación pasiva",
  "MD+2": "Recuperación activa y compensación de cargas",
  "MD-1": "Activación",
  "MD-2": "Velocidad",
  "MD-3": "Resistencia (duración)",
  "MD-4": "Fuerza (tensión)",
} as const;

const PLUS_TITLES: Partial<Record<number, TrainingDayTitle>> = {
  1: "MD+1",
  2: "MD+2",
};

const MINUS_TITLES: Partial<Record<number, TrainingDayTitle>> = {
  1: "MD-1",
  2: "MD-2",
  3: "MD-3",
  4: "MD-4",
};

export type TrainingDayTitle = keyof typeof TRAINING_DAY_COPY;

export type MatchDay = {
  readonly date: string;
  readonly cancelled: boolean;
};

export type TrainingDayName = {
  readonly title: TrainingDayTitle;
  readonly description: (typeof TRAINING_DAY_COPY)[TrainingDayTitle];
};

const MS_PER_DAY = 86_400_000;

function daysBetween(earlier: string, later: string): number {
  const ms =
    Date.parse(`${later}T12:00:00.000Z`) -
    Date.parse(`${earlier}T12:00:00.000Z`);
  return Math.round(ms / MS_PER_DAY);
}

function named(title: TrainingDayTitle | undefined): TrainingDayName | null {
  if (!title) {
    return null;
  }
  return { title, description: TRAINING_DAY_COPY[title] };
}

/** MD+1 and MD+2 win over a countdown. A match day stays unnamed. */
export function trainingDayName(
  sessionDate: string,
  matches: readonly MatchDay[]
): TrainingDayName | null {
  const activeDates = matches
    .filter((match) => !match.cancelled)
    .map((match) => match.date);

  if (activeDates.includes(sessionDate)) {
    return null;
  }

  const previous = activeDates
    .filter((date) => date < sessionDate)
    .sort()
    .at(-1);
  const sincePrevious = previous ? daysBetween(previous, sessionDate) : null;
  if (
    sincePrevious !== null &&
    sincePrevious >= 1 &&
    sincePrevious <= PLUS_DAYS
  ) {
    return named(PLUS_TITLES[sincePrevious]);
  }

  const next = activeDates
    .filter((date) => date > sessionDate)
    .sort()
    .at(0);
  const untilNext = next ? daysBetween(sessionDate, next) : null;
  if (untilNext !== null && untilNext >= 1 && untilNext <= MINUS_DAYS) {
    return named(MINUS_TITLES[untilNext]);
  }

  return null;
}
