import { describe, expect, it } from "vitest";
import { clockTime, fromWallClock, toWallClock } from "../team-time";

describe("team wall clock", () => {
  it.each([
    ["2026-07-06T22:30", "Europe/Madrid", "2026-07-06T20:30:00.000Z"],
    ["2026-12-07T00:15", "Europe/Madrid", "2026-12-06T23:15:00.000Z"],
    ["2026-03-29T01:59", "Europe/Madrid", "2026-03-29T00:59:00.000Z"],
    ["2026-03-29T03:00", "Europe/Madrid", "2026-03-29T01:00:00.000Z"],
    ["2026-10-25T03:00", "Europe/Madrid", "2026-10-25T02:00:00.000Z"],
    ["2026-07-06T18:00", "Atlantic/Canary", "2026-07-06T17:00:00.000Z"],
    ["2026-12-31T20:00", "America/Mexico_City", "2027-01-01T02:00:00.000Z"],
    ["2026-07-06T18:00", "Asia/Kolkata", "2026-07-06T12:30:00.000Z"],
  ])("reads %s in %s as %s and back", (wallClock, timeZone, instant) => {
    expect(fromWallClock(wallClock, timeZone).toISOString()).toBe(instant);
    expect(toWallClock(new Date(instant), timeZone)).toBe(wallClock);
  });

  it("moves a time that the March change skips one hour forward", () => {
    expect(
      fromWallClock("2026-03-29T02:30", "Europe/Madrid").toISOString()
    ).toBe("2026-03-29T01:30:00.000Z");
  });

  it("shows only the clock time", () => {
    expect(clockTime("2026-07-06T18:05")).toBe("18:05");
  });
});
