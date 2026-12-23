import { describe, expect, it } from "vitest";
import {
  defaultDurationMinutes,
  openingMinutes,
  SESSION_MINUTES_MAX,
  SESSION_MINUTES_MIN,
  stepMinutes,
} from "./session-duration";

const range = { min: SESSION_MINUTES_MIN, max: SESSION_MINUTES_MAX };
const startsAt = new Date("2026-12-23T17:00:00.000Z");
const endsAt = new Date("2026-12-23T18:15:00.000Z");
const unlogged = {
  sharedMinutes: null,
  durationMinutes: null,
  startsAt,
  endsAt,
};

describe("session minutes", () => {
  it("plans 80 minutes for a non-match session and 95 for a match", () => {
    expect(defaultDurationMinutes("TRAINING")).toBe(80);
    expect(defaultDurationMinutes("MATCH")).toBe(95);
  });

  it("steps from the current value without snapping", () => {
    expect(stepMinutes(63, 5, range)).toBe(68);
    expect(stepMinutes(63, -5, range)).toBe(58);
    expect(stepMinutes(63, 1, range)).toBe(64);
    expect(stepMinutes(63, -1, range)).toBe(62);
  });

  it("stays inside the range", () => {
    expect(stepMinutes(3, -5, range)).toBe(1);
    expect(stepMinutes(298, 5, range)).toBe(300);
    expect(stepMinutes(3, -5, { min: 0, max: 300 })).toBe(0);
  });

  it("opens on the logged team minutes", () => {
    expect(
      openingMinutes({ ...unlogged, sharedMinutes: 63, durationMinutes: 90 })
    ).toBe(63);
  });

  it("opens on minutes typed in the retired banner when none are logged", () => {
    expect(openingMinutes({ ...unlogged, durationMinutes: 90 })).toBe(90);
  });

  it("opens on the planned length when nothing was typed", () => {
    expect(openingMinutes(unlogged)).toBe(75);
    expect(openingMinutes({ ...unlogged, endsAt: startsAt })).toBe(1);
    expect(
      openingMinutes({
        ...unlogged,
        endsAt: new Date("2026-12-24T17:00:00.000Z"),
      })
    ).toBe(300);
  });
});
