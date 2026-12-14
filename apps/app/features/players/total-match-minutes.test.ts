import { describe, expect, it } from "vitest";
import {
  type SeasonMatchMinuteRow,
  type SeasonWindow,
  sortPlayersByMinutes,
  totalMatchMinutesByPlayer,
} from "./total-match-minutes";

const season: SeasonWindow = {
  startDate: "2026-08-01",
  endDate: "2027-05-31",
  timeZone: "Europe/Madrid",
};

function row(
  overrides: Partial<SeasonMatchMinuteRow> &
    Pick<SeasonMatchMinuteRow, "playerId" | "startsAt">
): SeasonMatchMinuteRow {
  return {
    minutesPlayed: 90,
    sessionType: "MATCH",
    sessionStatus: "COMPLETED",
    ...overrides,
  };
}

describe("totalMatchMinutesByPlayer", () => {
  it("sums stored match minutes per player and returns 0 when a player has no row", () => {
    const totals = totalMatchMinutesByPlayer(
      ["ana", "leo"],
      [
        row({
          playerId: "ana",
          minutesPlayed: 40,
          startsAt: new Date("2026-09-12T16:00:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 50,
          startsAt: new Date("2026-09-19T16:00:00.000Z"),
        }),
        row({
          playerId: "leo",
          minutesPlayed: 0,
          startsAt: new Date("2026-09-12T16:00:00.000Z"),
        }),
      ],
      season
    );

    expect(totals.ana).toBe(90);
    expect(totals.leo).toBe(0);
  });

  it("ignores cancelled matches, trainings, and other session types", () => {
    const totals = totalMatchMinutesByPlayer(
      ["ana"],
      [
        row({
          playerId: "ana",
          minutesPlayed: 90,
          sessionStatus: "CANCELLED",
          startsAt: new Date("2026-09-12T16:00:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 80,
          sessionType: "TRAINING",
          startsAt: new Date("2026-09-13T16:00:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 30,
          sessionType: "RECOVERY",
          startsAt: new Date("2026-09-14T16:00:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 20,
          sessionType: "OTHER",
          startsAt: new Date("2026-09-15T16:00:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 15,
          sessionStatus: "SCHEDULED",
          startsAt: new Date("2026-09-16T16:00:00.000Z"),
        }),
      ],
      season
    );

    expect(totals.ana).toBe(15);
  });

  it("ignores matches outside the active season, including timezone boundary days", () => {
    const totals = totalMatchMinutesByPlayer(
      ["ana"],
      [
        row({
          playerId: "ana",
          minutesPlayed: 10,
          startsAt: new Date("2026-07-31T20:00:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 11,
          startsAt: new Date("2026-07-31T22:30:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 12,
          startsAt: new Date("2027-05-31T21:00:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 13,
          startsAt: new Date("2027-05-31T22:30:00.000Z"),
        }),
        row({
          playerId: "ana",
          minutesPlayed: 14,
          startsAt: new Date("2025-10-04T16:00:00.000Z"),
        }),
      ],
      season
    );

    expect(totals.ana).toBe(23);
  });

  it("treats null minutes as absent and returns 0 for every player when there is no season", () => {
    const rows = [
      row({
        playerId: "ana",
        minutesPlayed: null,
        startsAt: new Date("2026-09-12T16:00:00.000Z"),
      }),
      row({
        playerId: "ana",
        minutesPlayed: 25,
        startsAt: new Date("2026-09-19T16:00:00.000Z"),
      }),
    ];

    expect(totalMatchMinutesByPlayer(["ana", "leo"], rows, season)).toEqual({
      ana: 25,
      leo: 0,
    });
    expect(totalMatchMinutesByPlayer(["ana", "leo"], rows, null)).toEqual({
      ana: 0,
      leo: 0,
    });
  });

  it("does not include a player who is outside the roster", () => {
    const totals = totalMatchMinutesByPlayer(
      ["ana"],
      [
        row({
          playerId: "archived",
          minutesPlayed: 90,
          startsAt: new Date("2026-09-12T16:00:00.000Z"),
        }),
      ],
      season
    );

    expect(totals).toEqual({ ana: 0 });
  });
});

describe("sortPlayersByMinutes", () => {
  const player = (id: string, name: string) => ({ id, name });

  it("puts the most minutes first and 0 minutes last", () => {
    const sorted = sortPlayersByMinutes(
      [player("a", "Ana"), player("b", "Beto"), player("c", "Carla")],
      { a: 0, b: 95, c: 40 }
    );
    expect(sorted.map((p) => p.id)).toEqual(["b", "c", "a"]);
  });

  it("breaks ties by name with Spanish collation", () => {
    const sorted = sortPlayersByMinutes(
      [player("z", "Zoe"), player("o", "Óscar"), player("a", "Álvaro")],
      { z: 10, o: 10, a: 10 }
    );
    expect(sorted.map((p) => p.name)).toEqual(["Álvaro", "Óscar", "Zoe"]);
  });

  it("treats a missing entry as 0 and does not mutate the input", () => {
    const input = [player("a", "Ana"), player("b", "Beto")];
    const sorted = sortPlayersByMinutes(input, { b: 5 });
    expect(sorted.map((p) => p.id)).toEqual(["b", "a"]);
    expect(input.map((p) => p.id)).toEqual(["a", "b"]);
  });
});
