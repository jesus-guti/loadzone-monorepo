import { describe, expect, it } from "vitest";
import { type MatchDay, trainingDayName } from "./training-day-name";

const sundayWeek: readonly MatchDay[] = [
  { date: "2026-12-13", cancelled: false },
  { date: "2026-12-20", cancelled: false },
];

describe("trainingDayName", () => {
  it("names the days of a Sunday-to-Sunday microcycle", () => {
    expect(trainingDayName("2026-12-14", sundayWeek)).toEqual({
      title: "MD+1",
      description: "Recuperación pasiva",
    });
    expect(trainingDayName("2026-12-15", sundayWeek)).toEqual({
      title: "MD+2",
      description: "Recuperación activa y compensación de cargas",
    });
    expect(trainingDayName("2026-12-16", sundayWeek)).toEqual({
      title: "MD-4",
      description: "Fuerza (tensión)",
    });
    expect(trainingDayName("2026-12-17", sundayWeek)).toEqual({
      title: "MD-3",
      description: "Resistencia (duración)",
    });
    expect(trainingDayName("2026-12-18", sundayWeek)).toEqual({
      title: "MD-2",
      description: "Velocidad",
    });
    expect(trainingDayName("2026-12-19", sundayWeek)).toEqual({
      title: "MD-1",
      description: "Activación",
    });
    expect(trainingDayName("2026-12-13", sundayWeek)).toBeNull();
    expect(trainingDayName("2026-12-20", sundayWeek)).toBeNull();
  });

  it("stays unnamed when no match sits within two days behind or four ahead", () => {
    expect(
      trainingDayName("2026-12-16", [
        { date: "2026-12-01", cancelled: false },
        { date: "2026-12-30", cancelled: false },
      ])
    ).toBeNull();
    expect(trainingDayName("2026-12-16", [])).toBeNull();
  });

  it("ignores a cancelled match", () => {
    expect(
      trainingDayName("2026-12-16", [{ date: "2026-12-20", cancelled: true }])
    ).toBeNull();
    expect(
      trainingDayName("2026-12-14", [
        { date: "2026-12-13", cancelled: true },
        { date: "2026-12-14", cancelled: false },
      ])
    ).toBeNull();
    expect(
      trainingDayName("2026-12-14", [
        { date: "2026-12-13", cancelled: false },
        { date: "2026-12-14", cancelled: true },
      ])
    ).toEqual({
      title: "MD+1",
      description: "Recuperación pasiva",
    });
  });

  it("names a midweek match with the same offsets", () => {
    const wednesday: readonly MatchDay[] = [
      { date: "2026-12-16", cancelled: false },
    ];
    expect(trainingDayName("2026-12-16", wednesday)).toBeNull();
    expect(trainingDayName("2026-12-17", wednesday)?.title).toBe("MD+1");
    expect(trainingDayName("2026-12-18", wednesday)?.title).toBe("MD+2");
    expect(trainingDayName("2026-12-19", wednesday)).toBeNull();
    expect(trainingDayName("2026-12-15", wednesday)?.title).toBe("MD-1");
    expect(trainingDayName("2026-12-14", wednesday)?.title).toBe("MD-2");
    expect(trainingDayName("2026-12-13", wednesday)?.title).toBe("MD-3");
    expect(trainingDayName("2026-12-12", wednesday)?.title).toBe("MD-4");
    expect(trainingDayName("2026-12-11", wednesday)).toBeNull();
  });

  it("prefers MD+ when the day is both just after a match and counting down to the next", () => {
    expect(
      trainingDayName("2026-12-14", [
        { date: "2026-12-13", cancelled: false },
        { date: "2026-12-16", cancelled: false },
      ])?.title
    ).toBe("MD+1");
  });
});
