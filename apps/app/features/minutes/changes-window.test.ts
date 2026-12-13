import { describe, expect, it } from "vitest";
import { changeWindow, substitutionsUnchanged } from "./changes-window";

const startsAt = new Date("2026-12-13T17:00:00.000Z");

describe("changeWindow", () => {
  it("names the kickoff in the team timezone and opens at that instant", () => {
    const before = new Date("2026-12-13T16:59:59.000Z");

    expect(
      changeWindow({ startsAt, timeZone: "Europe/Madrid", now: before })
    ).toEqual({
      status: "closed",
      message: "Los cambios se pueden anotar desde las 18:00",
    });
    expect(
      changeWindow({ startsAt, timeZone: "Atlantic/Canary", now: before })
    ).toEqual({
      status: "closed",
      message: "Los cambios se pueden anotar desde las 17:00",
    });
    expect(
      changeWindow({ startsAt, timeZone: "Europe/Madrid", now: startsAt })
        .status
    ).toBe("open");
    expect(
      changeWindow({
        startsAt,
        timeZone: "Europe/Madrid",
        now: new Date(startsAt.getTime() + 1),
      }).status
    ).toBe("open");
  });

  it("uses Madrid when the team timezone is blank or unknown", () => {
    const before = new Date("2026-12-13T16:59:59.000Z");
    const closed = {
      status: "closed",
      message: "Los cambios se pueden anotar desde las 18:00",
    };

    expect(changeWindow({ startsAt, timeZone: "  ", now: before })).toEqual(
      closed
    );
    expect(
      changeWindow({ startsAt, timeZone: "Not/AZone", now: before })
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
