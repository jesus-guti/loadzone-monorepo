import { describe, expect, it } from "vitest";
import { changeWindow, substitutionsUnchanged } from "./changes-window";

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
