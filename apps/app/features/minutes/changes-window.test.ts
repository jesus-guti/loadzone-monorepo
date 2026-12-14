import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  changeWindow,
  kickoffInstant,
  substitutionsUnchanged,
} from "./changes-window";

// Vercel runs the server in UTC: a session typed as 17:00 is stored as 17:00Z.
const originalTimeZone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "UTC";
});
afterAll(() => {
  process.env.TZ = originalTimeZone;
});

const startsAt = new Date("2026-12-13T17:00:00.000Z");

describe("kickoffInstant", () => {
  it("reads the stored wall clock as team time in winter (CET)", () => {
    const kickoff = kickoffInstant(startsAt, "Europe/Madrid");
    expect(kickoff.toISOString()).toBe("2026-12-13T16:00:00.000Z");
    expect(
      changeWindow({
        startsAt: kickoff,
        timeZone: "Europe/Madrid",
        now: new Date("2026-12-13T15:59:00.000Z"),
      })
    ).toEqual({
      status: "closed",
      message: "Los cambios se pueden anotar desde las 17:00",
    });
    expect(
      changeWindow({
        startsAt: kickoff,
        timeZone: "Europe/Madrid",
        now: kickoff,
      }).status
    ).toBe("open");
  });

  it("reads the stored wall clock as team time in summer (CEST)", () => {
    const stored = new Date("2026-06-13T17:00:00.000Z");
    const kickoff = kickoffInstant(stored, "Europe/Madrid");
    expect(kickoff.toISOString()).toBe("2026-06-13T15:00:00.000Z");
    expect(
      changeWindow({
        startsAt: kickoff,
        timeZone: "Europe/Madrid",
        now: new Date("2026-06-13T14:59:00.000Z"),
      })
    ).toEqual({
      status: "closed",
      message: "Los cambios se pueden anotar desde las 17:00",
    });
    expect(
      changeWindow({
        startsAt: kickoff,
        timeZone: "Europe/Madrid",
        now: kickoff,
      }).status
    ).toBe("open");
  });

  it("uses Madrid when the team timezone is blank or unknown", () => {
    expect(kickoffInstant(startsAt, " ").toISOString()).toBe(
      "2026-12-13T16:00:00.000Z"
    );
    expect(kickoffInstant(startsAt, "Not/AZone").toISOString()).toBe(
      "2026-12-13T16:00:00.000Z"
    );
  });
});

describe("changeWindow", () => {
  // The kickoff instant of a match shown as 17:00 in Madrid (CET).
  const kickoff = new Date("2026-12-13T16:00:00.000Z");

  it("names the kickoff in the team timezone and opens at that instant", () => {
    const before = new Date("2026-12-13T15:59:59.000Z");

    expect(
      changeWindow({
        startsAt: kickoff,
        timeZone: "Europe/Madrid",
        now: before,
      })
    ).toEqual({
      status: "closed",
      message: "Los cambios se pueden anotar desde las 17:00",
    });
    expect(
      changeWindow({
        startsAt: kickoff,
        timeZone: "Atlantic/Canary",
        now: before,
      })
    ).toEqual({
      status: "closed",
      message: "Los cambios se pueden anotar desde las 16:00",
    });
    expect(
      changeWindow({
        startsAt: kickoff,
        timeZone: "Europe/Madrid",
        now: kickoff,
      }).status
    ).toBe("open");
    expect(
      changeWindow({
        startsAt: kickoff,
        timeZone: "Europe/Madrid",
        now: new Date(kickoff.getTime() + 1),
      }).status
    ).toBe("open");
  });

  it("uses Madrid when the team timezone is blank or unknown", () => {
    const before = new Date("2026-12-13T15:59:59.000Z");
    const closed = {
      status: "closed",
      message: "Los cambios se pueden anotar desde las 17:00",
    };

    expect(
      changeWindow({ startsAt: kickoff, timeZone: "  ", now: before })
    ).toEqual(closed);
    expect(
      changeWindow({ startsAt: kickoff, timeZone: "Not/AZone", now: before })
    ).toEqual(closed);
  });
});

describe("substitutionsUnchanged", () => {
  const first = { minute: 60, playerOutId: "p0", playerInId: "b1" };
  const second = { minute: 70, playerOutId: "p1", playerInId: null };

  it("matches the same changes in any order and rejects a different list", () => {
    expect(substitutionsUnchanged([first, second], [second, first])).toBe(true);
    expect(substitutionsUnchanged([], [])).toBe(true);
    expect(substitutionsUnchanged([first], [])).toBe(false);
    expect(substitutionsUnchanged([first], [second])).toBe(false);
    expect(
      substitutionsUnchanged([first], [{ ...first, playerInId: "b2" }])
    ).toBe(false);
  });
});
