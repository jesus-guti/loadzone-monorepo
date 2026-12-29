import { describe, expect, it } from "vitest";
import { compareMicrocycle, type LoadDay, summarizeLoad } from "./comparison";
import {
  buildMicrocycleSheet,
  type MicrocyclePlayerInput,
} from "./microcycles";

function recorded(load: number): LoadDay {
  return { kind: "recorded", rpe: 1, minutes: load, load };
}

function week(loads: readonly number[]): LoadDay[] {
  return loads.map(recorded);
}

function compare(input: {
  readonly players: readonly MicrocyclePlayerInput[];
  readonly sessionDates: readonly string[];
  readonly minutesByDate?: Readonly<Record<string, number>>;
  readonly today?: string;
}) {
  const sheet = buildMicrocycleSheet({
    seasonStart: "2026-08-03",
    seasonEnd: "2026-08-09",
    matchDates: [],
    sessionDates: input.sessionDates,
    minutesByDate: input.minutesByDate,
    players: input.players,
  });
  const [microcycle] = sheet.microcycles;
  if (!microcycle) {
    throw new Error("The fixture season has one week");
  }
  return compareMicrocycle({
    sheet,
    microcycle,
    today: input.today ?? "2026-08-09",
  });
}

function player(
  id: string,
  rpeByDate: Readonly<Record<string, number>>,
  minutesByDate?: Readonly<Record<string, number>>
): MicrocyclePlayerInput {
  return { id, name: id, shirtNumber: null, rpeByDate, minutesByDate };
}

describe("compareMicrocycle", () => {
  it("counts a rest day as 0 and leaves a missing report out", () => {
    const { players } = compare({
      sessionDates: ["2026-08-03", "2026-08-04", "2026-08-05"],
      players: [player("a", { "2026-08-03": 5, "2026-08-04": 5 })],
    });
    const summary = players[0]?.summary;

    expect(summary?.days.map((day) => day.kind)).toEqual([
      "recorded",
      "recorded",
      "missing",
      "rest",
      "rest",
      "rest",
      "rest",
    ]);
    expect(summary?.total).toBe(800);
    expect(summary?.mean).toBeCloseTo(133.333, 3);
    expect(summary?.deviation).toBeCloseTo(188.562, 3);
  });

  it("keeps a reported RPE of 0 as a real zero", () => {
    const { players } = compare({
      sessionDates: ["2026-08-03", "2026-08-04"],
      players: [player("a", { "2026-08-03": 5, "2026-08-04": 0 })],
    });

    expect(players[0]?.summary.days[1]).toEqual({
      kind: "recorded",
      rpe: 0,
      minutes: 80,
      load: 0,
    });
    expect(players[0]?.summary.total).toBe(400);
  });

  it("takes a double session as one observation with both minutes", () => {
    const { players } = compare({
      sessionDates: ["2026-08-03", "2026-08-03"],
      minutesByDate: { "2026-08-03": 150 },
      players: [player("a", { "2026-08-03": 4 })],
    });

    expect(players[0]?.summary.days).toHaveLength(7);
    expect(players[0]?.summary.days[0]).toEqual({
      kind: "recorded",
      rpe: 4,
      minutes: 150,
      load: 600,
    });
  });

  it("leaves the days after today out", () => {
    const { players } = compare({
      sessionDates: ["2026-08-03", "2026-08-04", "2026-08-06"],
      today: "2026-08-04",
      players: [player("a", { "2026-08-03": 5, "2026-08-04": 7 })],
    });
    const summary = players[0]?.summary;

    expect(summary?.days.slice(2).map((day) => day.kind)).toEqual([
      "upcoming",
      "upcoming",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(summary?.mean).toBe(480);
    expect(summary?.deviation).toBe(80);
  });

  it("uses the player's own minutes", () => {
    const { players } = compare({
      sessionDates: ["2026-08-03"],
      players: [player("a", { "2026-08-03": 6 }, { "2026-08-03": 30 })],
    });

    expect(players[0]?.summary.total).toBe(180);
  });

  it("does not turn an RPE without minutes into a load", () => {
    const { players, team } = compare({
      sessionDates: ["2026-08-03"],
      players: [player("a", { "2026-08-03": 5, "2026-08-04": 7 })],
    });

    expect(players[0]?.summary.days[1]).toEqual({ kind: "no-minutes", rpe: 7 });
    expect(players[0]?.summary.total).toBe(400);
    expect(players[0]?.summary.mean).toBeCloseTo(66.667, 3);
    expect(team.summary.days[1]).toEqual({ kind: "no-minutes", rpe: 7 });
  });

  it("summarizes the team from its daily series, not from player indices", () => {
    const { players, team } = compare({
      sessionDates: ["2026-08-03", "2026-08-04"],
      players: [
        player("a", { "2026-08-03": 8, "2026-08-04": 2 }),
        player("b", { "2026-08-03": 2, "2026-08-04": 8 }),
        player("c", { "2026-08-04": 0 }),
      ],
    });

    expect(team.responses).toEqual([2, 3, 0, 0, 0, 0, 0]);
    expect(team.summary.days.slice(0, 2)).toEqual([
      { kind: "recorded", rpe: 5, minutes: 80, load: 400 },
      { kind: "recorded", rpe: 5, minutes: 80, load: 400 },
    ]);
    expect(team.summary.total).toBe(800);
    expect(team.summary.indices).toMatchObject({ kind: "calculable" });

    const teamMonotony =
      team.summary.indices.kind === "calculable"
        ? team.summary.indices.monotony
        : 0;
    const playerMonotony =
      players[0]?.summary.indices.kind === "calculable"
        ? players[0].summary.indices.monotony
        : 0;
    expect(teamMonotony).toBeCloseTo(0.632, 3);
    expect(playerMonotony).toBeCloseTo(0.516, 3);
  });

  it("reports a team RPE of 0 when every report is 0", () => {
    const { team } = compare({
      sessionDates: ["2026-08-03"],
      players: [player("a", { "2026-08-03": 0 })],
    });

    expect(team.summary.days[0]).toEqual({
      kind: "recorded",
      rpe: 0,
      minutes: 80,
      load: 0,
    });
  });
});

describe("summarizeLoad", () => {
  it.each([
    [[300, 700], 2.5, "red"],
    [[200, 600], 2, "orange"],
    [[100, 500], 1.5, "yellow"],
  ])("reaches the level exactly at %j", (loads, monotony, level) => {
    expect(summarizeLoad(week(loads)).indices).toMatchObject({
      monotony,
      level,
    });
  });

  it("raises the level on IFA alone", () => {
    const { indices } = summarizeLoad(week([0, 1000, 0, 1000, 1000, 1000, 0]));

    expect(indices).toMatchObject({ level: "orange" });
    expect.assert(indices.kind === "calculable");
    expect(indices.monotony).toBeLessThan(1.5);
    expect(indices.strain).toBeCloseTo(4618.8, 1);
  });

  it("does not round before choosing the level", () => {
    const { indices } = summarizeLoad(week([428, 1000]));

    expect(indices).toMatchObject({ level: "orange" });
    expect.assert(indices.kind === "calculable");
    expect(indices.monotony).toBeCloseTo(2.4965, 4);
  });

  it("stays green below every threshold", () => {
    expect(summarizeLoad(week([0, 500])).indices).toMatchObject({
      monotony: 1,
      strain: 500,
      level: "green",
    });
  });

  it("needs two recorded days, even with rest days around", () => {
    const summary = summarizeLoad([recorded(400), { kind: "rest" }]);

    expect(summary.total).toBe(400);
    expect(summary.indices).toEqual({
      kind: "not-calculable",
      reason: "few-records",
    });
  });

  it("has no figures without a recorded day", () => {
    expect(
      summarizeLoad([{ kind: "rest" }, { kind: "missing" }])
    ).toMatchObject({
      total: null,
      mean: null,
      deviation: null,
      indices: { kind: "not-calculable", reason: "few-records" },
    });
  });

  it("does not judge equal loads", () => {
    const summary = summarizeLoad(week([400, 400]));

    expect(summary.deviation).toBe(0);
    expect(summary.indices).toEqual({
      kind: "not-calculable",
      reason: "zero-deviation",
    });
  });
});
