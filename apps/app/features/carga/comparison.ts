import { meanTrainedRpe } from "@repo/database/trained-rpe";
import type { Microcycle, MicrocycleSheet } from "./microcycles";

export type LoadDay =
  | {
      readonly kind: "recorded";
      readonly rpe: number;
      readonly minutes: number;
      readonly load: number;
    }
  | { readonly kind: "no-minutes"; readonly rpe: number }
  | { readonly kind: "missing" }
  | { readonly kind: "rest" }
  | { readonly kind: "upcoming" };

export type LoadLevel = "red" | "orange" | "yellow" | "green";

export type LoadIndices =
  | {
      readonly kind: "calculable";
      readonly monotony: number;
      readonly strain: number;
      readonly level: LoadLevel;
    }
  | {
      readonly kind: "not-calculable";
      readonly reason: "few-records" | "zero-deviation";
    };

export type LoadSummary = {
  readonly days: readonly LoadDay[];
  readonly total: number | null;
  readonly mean: number | null;
  readonly deviation: number | null;
  readonly indices: LoadIndices;
};

export type PlayerComparison = {
  readonly id: string;
  readonly name: string;
  readonly shirtNumber: number | null;
  readonly summary: LoadSummary;
};

export type TeamComparison = {
  readonly summary: LoadSummary;
  readonly responses: readonly number[];
};

export type MicrocycleComparison = {
  readonly players: readonly PlayerComparison[];
  readonly team: TeamComparison;
};

export const LEVEL_THRESHOLDS = [
  { level: "red", monotony: 2.5, strain: 6000 },
  { level: "orange", monotony: 2, strain: 4500 },
  { level: "yellow", monotony: 1.5, strain: 3000 },
] as const;

const MIN_RECORDED_DAYS = 2;

function levelFor(monotony: number, strain: number): LoadLevel {
  const reached = LEVEL_THRESHOLDS.find(
    (threshold) => monotony >= threshold.monotony || strain >= threshold.strain
  );
  return reached?.level ?? "green";
}

export function summarizeLoad(days: readonly LoadDay[]): LoadSummary {
  const recorded = days.filter((day) => day.kind === "recorded").length;
  if (recorded === 0) {
    return {
      days,
      total: null,
      mean: null,
      deviation: null,
      indices: { kind: "not-calculable", reason: "few-records" },
    };
  }

  const observations = days.flatMap((day) => {
    if (day.kind === "recorded") {
      return [day.load];
    }
    return day.kind === "rest" ? [0] : [];
  });
  const total = observations.reduce((sum, load) => sum + load, 0);
  const mean = total / observations.length;
  const deviation = Math.sqrt(
    observations.reduce((sum, load) => sum + (load - mean) ** 2, 0) /
      observations.length
  );
  const summary = { days, total, mean, deviation };

  if (recorded < MIN_RECORDED_DAYS) {
    return {
      ...summary,
      indices: { kind: "not-calculable", reason: "few-records" },
    };
  }
  if (deviation === 0) {
    return {
      ...summary,
      indices: { kind: "not-calculable", reason: "zero-deviation" },
    };
  }

  const monotony = mean / deviation;
  const strain = total * monotony;
  return {
    ...summary,
    indices: {
      kind: "calculable",
      monotony,
      strain,
      level: levelFor(monotony, strain),
    },
  };
}

function loadDay(input: {
  readonly upcoming: boolean;
  readonly sessionDay: boolean;
  readonly rpe: number | null;
  readonly minutes: number | null;
  readonly load: (rpe: number, minutes: number) => number;
}): LoadDay {
  const { upcoming, sessionDay, rpe, minutes } = input;
  if (upcoming) {
    return { kind: "upcoming" };
  }
  if (rpe === null) {
    return { kind: sessionDay ? "missing" : "rest" };
  }
  if (minutes === null) {
    return { kind: "no-minutes", rpe };
  }
  return { kind: "recorded", rpe, minutes, load: input.load(rpe, minutes) };
}

export function compareMicrocycle({
  sheet,
  microcycle,
  today,
}: {
  readonly sheet: MicrocycleSheet;
  readonly microcycle: Microcycle;
  readonly today: string;
}): MicrocycleComparison {
  const week = microcycle.days.map((day) => ({
    day,
    offset: sheet.days.findIndex((candidate) => candidate.key === day.key),
  }));

  const players = sheet.players.map((player) => ({
    id: player.id,
    name: player.name,
    shirtNumber: player.shirtNumber,
    summary: summarizeLoad(
      week.map(({ day, offset }) =>
        loadDay({
          upcoming: day.key > today,
          sessionDay: day.minutes > 0,
          rpe: player.rpe[offset] ?? null,
          minutes: player.minutes[offset] ?? null,
          load: (rpe, minutes) => rpe * minutes,
        })
      )
    ),
  }));

  const reports = week.map(({ offset }) =>
    sheet.players.flatMap((player) => {
      const rpe = player.rpe[offset] ?? null;
      return rpe === null ? [] : [rpe];
    })
  );
  const teamDays = week.map(({ day }, index) => {
    const reported = reports[index] ?? [];
    return loadDay({
      upcoming: day.key > today,
      sessionDay: day.minutes > 0,
      rpe: reported.length === 0 ? null : (meanTrainedRpe(reported) ?? 0),
      minutes: day.minutes > 0 ? day.minutes : null,
      load: () => day.teamLoad,
    });
  });

  return {
    players,
    team: {
      summary: summarizeLoad(teamDays),
      responses: reports.map((reported) => reported.length),
    },
  };
}
