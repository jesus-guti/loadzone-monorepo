import {
  FULL_MATCH_LENGTH_DEFAULT,
  SHARED_SESSION_MINUTES_DEFAULT,
} from "@repo/database/session-minutes";
import { describe, expect, it } from "vitest";
import { buildMicrocycleSheet, openingMicrocycle } from "./microcycles";

describe("buildMicrocycleSheet", () => {
  it("starts microcycle 1 on the Monday of a midweek season start", () => {
    const sheet = buildMicrocycleSheet({
      seasonStart: "2026-08-05",
      seasonEnd: "2026-08-05",
      matchDates: [],
      sessionDates: ["2026-08-05"],
      players: [],
    });

    expect(sheet.days.map((day) => day.key)).toEqual([
      "2026-08-03",
      "2026-08-04",
      "2026-08-05",
      "2026-08-06",
      "2026-08-07",
      "2026-08-08",
      "2026-08-09",
    ]);
    expect(sheet.microcycles).toHaveLength(1);
    expect(sheet.days.map((day) => day.matchDay)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("labels a match week and the day after, and leaves a matchless week blank", () => {
    const sheet = buildMicrocycleSheet({
      seasonStart: "2026-08-10",
      seasonEnd: "2026-08-23",
      matchDates: ["2026-08-16", "2026-08-19"],
      sessionDates: ["2026-08-16", "2026-08-19"],
      players: [],
    });

    const labels = sheet.days.map((day) => day.matchDay);
    expect(labels.slice(0, 7)).toEqual([
      "MD-6",
      "MD-5",
      "MD-4",
      "MD-3",
      "MD-2",
      "MD-1",
      "MD",
    ]);
    expect(labels.slice(7, 14)).toEqual([
      "MD+1",
      "MD-1",
      "MD",
      "MD+1",
      "MD+2",
      "MD+3",
      "MD+4",
    ]);

    const breakWeek = buildMicrocycleSheet({
      seasonStart: "2026-08-24",
      seasonEnd: "2026-08-30",
      matchDates: [],
      sessionDates: [],
      players: [],
    });
    expect(breakWeek.days.every((day) => day.matchDay === null)).toBe(true);
  });

  it("uses 80 minutes on training days, 95 on matches, and averages only players who reported", () => {
    const sheet = buildMicrocycleSheet({
      seasonStart: "2026-08-03",
      seasonEnd: "2026-08-04",
      matchDates: [],
      sessionDates: ["2026-08-03"],
      players: [
        {
          id: "a",
          name: "Aitor",
          shirtNumber: null,
          rpeByDate: { "2026-08-03": 6 },
        },
        {
          id: "b",
          name: "Bruno",
          shirtNumber: null,
          rpeByDate: { "2026-08-03": 8 },
        },
        { id: "c", name: "Carlos", shirtNumber: null, rpeByDate: {} },
      ],
    });

    const monday = sheet.days[0];
    const tuesday = sheet.days[1];
    expect(monday?.minutes).toBe(SHARED_SESSION_MINUTES_DEFAULT);
    expect(monday?.teamLoad).toBe(
      Math.round(((6 + 8) / 2) * SHARED_SESSION_MINUTES_DEFAULT)
    );
    expect(sheet.players.map((player) => player.rpe[0])).toEqual([6, 8, null]);
    expect(sheet.players.map((player) => player.minutes.slice(0, 2))).toEqual([
      [80, null],
      [80, null],
      [80, null],
    ]);
    expect(tuesday?.minutes).toBe(0);
    expect(tuesday?.teamLoad).toBe(0);
    expect(sheet.microcycles[0]?.loadSum).toBe(monday?.teamLoad ?? 0);

    const acuteAfterRest = ((monday?.teamLoad ?? 0) + 0) / 2;
    expect(tuesday?.acute).toBe(Math.round(acuteAfterRest));

    const matchDay = buildMicrocycleSheet({
      seasonStart: "2026-08-03",
      seasonEnd: "2026-08-03",
      matchDates: ["2026-08-03"],
      sessionDates: ["2026-08-03"],
      players: [
        {
          id: "a",
          name: "Aitor",
          shirtNumber: null,
          rpeByDate: { "2026-08-03": 7 },
        },
      ],
    });
    expect(matchDay.days[0]?.minutes).toBe(FULL_MATCH_LENGTH_DEFAULT);
    expect(matchDay.players[0]?.minutes[0]).toBe(FULL_MATCH_LENGTH_DEFAULT);
  });

  it("leaves a reported RPE of 0 out of the team mean", () => {
    const sheet = buildMicrocycleSheet({
      seasonStart: "2026-08-03",
      seasonEnd: "2026-08-04",
      matchDates: [],
      sessionDates: ["2026-08-03", "2026-08-04"],
      players: [
        {
          id: "a",
          name: "Aitor",
          shirtNumber: null,
          rpeByDate: { "2026-08-03": 6, "2026-08-04": 0 },
        },
        {
          id: "b",
          name: "Bruno",
          shirtNumber: null,
          rpeByDate: { "2026-08-03": 0 },
        },
      ],
    });

    expect(sheet.days[0]?.teamLoad).toBe(6 * SHARED_SESSION_MINUTES_DEFAULT);
    expect(sheet.days[1]?.teamLoad).toBe(0);
    expect(sheet.players[1]?.rpe[0]).toBe(0);
  });

  it("uses logged team day minutes, including the sum of two matches", () => {
    const sheet = buildMicrocycleSheet({
      seasonStart: "2026-08-03",
      seasonEnd: "2026-08-03",
      matchDates: ["2026-08-03"],
      sessionDates: ["2026-08-03"],
      minutesByDate: { "2026-08-03": 96 + 90 },
      players: [
        {
          id: "a",
          name: "Aitor",
          shirtNumber: null,
          rpeByDate: { "2026-08-03": 5 },
        },
      ],
    });
    expect(sheet.days[0]?.minutes).toBe(186);
    expect(sheet.days[0]?.teamLoad).toBe(5 * 186);
  });

  it("keeps a player's own minutes out of the team load", () => {
    const sheet = buildMicrocycleSheet({
      seasonStart: "2026-08-03",
      seasonEnd: "2026-08-04",
      matchDates: [],
      sessionDates: ["2026-08-03"],
      players: [
        {
          id: "a",
          name: "Aitor",
          shirtNumber: 4,
          rpeByDate: { "2026-08-03": 6, "2026-08-04": 5 },
          minutesByDate: { "2026-08-03": 30, "2026-08-04": 45 },
        },
        {
          id: "b",
          name: "Bruno",
          shirtNumber: null,
          rpeByDate: { "2026-08-03": 8 },
          minutesByDate: { "2026-08-03": 0 },
        },
      ],
    });

    expect(sheet.players.map((player) => player.minutes.slice(0, 2))).toEqual([
      [30, 45],
      [0, null],
    ]);
    expect(sheet.players.map((player) => player.shirtNumber)).toEqual([
      4,
      null,
    ]);
    expect(sheet.days[0]?.teamLoad).toBe(560);
    expect(sheet.days[1]?.teamLoad).toBe(0);
  });
});

describe("openingMicrocycle", () => {
  const { microcycles } = buildMicrocycleSheet({
    seasonStart: "2026-08-03",
    seasonEnd: "2026-08-23",
    matchDates: [],
    sessionDates: [],
    players: [],
  });

  it.each([
    ["before the season", "2026-08-02", 1],
    ["during the second week", "2026-08-12", 2],
    ["on the last Sunday", "2026-08-23", 3],
    ["after the season", "2026-09-30", 3],
  ])("opens %s", (_label, today, expected) => {
    expect(openingMicrocycle(microcycles, today)?.index).toBe(expected);
  });

  it("has nothing to open without weeks", () => {
    expect(openingMicrocycle([], "2026-08-12")).toBeUndefined();
  });
});
