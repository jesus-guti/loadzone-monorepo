import { expect, it } from "vitest";
import { deriveExternalLoadMetrics } from "../external-load-metrics";

function splits(
  playerId: string,
  minutesPlayed: number,
  first: number,
  second: number
) {
  const row = {
    teamSessionId: "fixture",
    playerId,
    minutesPlayed,
    playerLoad: 360,
    hsrM: 900,
    accelerationsOver3: 120,
    recordingSeconds: 8100,
  };
  return [
    { ...row, split: "2nd.half", distanceM: second },
    { ...row, split: "all", distanceM: first + second },
    { ...row, split: "1st.half", distanceM: first },
  ];
}

it("uses played minutes and compares distance drops only for eligible players", () => {
  const metrics = deriveExternalLoadMetrics([
    ...splits("short", 59, 5900, 0),
    ...splits("full", 60, 5000, 4000),
    ...splits("steady", 90, 4500, 4500),
  ]);
  expect(metrics.get("short")).toEqual({
    sampleLabel: "muestra corta",
    metersPerMinute: 100,
    playerLoadPerMinute: 360 / 59,
    hsrMetersPerMinute: 900 / 59,
    accelerationsOver3PerMinute: 120 / 59,
  });
  expect(metrics.get("full")).toEqual({
    sampleLabel: null,
    metersPerMinute: 150,
    playerLoadPerMinute: 6,
    hsrMetersPerMinute: 15,
    accelerationsOver3PerMinute: 2,
    hsrPercent: 10,
    accelerationsOver3: 120,
    secondHalfDropPercent: 20,
    dropVsTeamPoints: 10,
  });
  expect(metrics.get("steady")).toMatchObject({
    metersPerMinute: 100,
    secondHalfDropPercent: 0,
    dropVsTeamPoints: -10,
  });
});

it("leaves undefined percentages and comparisons empty", () => {
  const metrics = deriveExternalLoadMetrics([
    ...splits("still", 80, 0, 0),
    ...splits("only", 80, 2000, 2500),
  ]);
  expect(metrics.get("still")).toMatchObject({
    hsrPercent: null,
    secondHalfDropPercent: null,
    dropVsTeamPoints: null,
  });
  expect(metrics.get("only")).toMatchObject({
    secondHalfDropPercent: -25,
    dropVsTeamPoints: null,
  });
});
