import { describe, expect, it, vi } from "vitest";
import { formatCargaMicrocycleCsv } from "./carga-csv";
import { loadMicrocycleSheet } from "./load-microcycle-sheet";
import { buildMicrocycleSheet } from "./microcycles";

const UTF8_BOM = "\uFEFF";

describe("formatCargaMicrocycleCsv", () => {
  it("writes the microcycle sheet in the Excel (es) dialect", () => {
    const sheet = buildMicrocycleSheet({
      seasonStart: "2026-08-05",
      seasonEnd: "2026-08-05",
      matchDates: [],
      sessionDates: ["2026-08-05"],
      players: [
        {
          id: "ana",
          name: "Ana López",
          rpeByDate: { "2026-08-05": 5 },
        },
        {
          id: "bea",
          name: "Bea; Ruiz",
          rpeByDate: {},
        },
        {
          id: "carlos",
          name: "Carlos",
          rpeByDate: { "2026-08-05": 0 },
        },
      ],
    });

    const csv = formatCargaMicrocycleCsv(sheet);
    const lines = csv
      .replace(UTF8_BOM, "")
      .split("\r\n")
      .filter((line) => line.length > 0);

    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(lines).toEqual([
      "Jugador;Microciclo 1;;;;;;",
      ";2026-08-03;2026-08-04;2026-08-05;2026-08-06;2026-08-07;2026-08-08;2026-08-09",
      "Ana López;;;5;;;;",
      '"Bea; Ruiz";;;;;;;',
      "Carlos;;;0;;;;",
      "Tiempo;0;0;80;0;0;0;0",
      "Carga del día;0;0;400;0;0;0;0",
      "Aguda 7d;0;0;133;100;80;67;57",
      "Crónica 28d;0;0;133;100;80;67;57",
      "A:C;0;0;1,00;1,00;1,00;1,00;1,00",
      "Sumatorio;400;;;;;;",
    ]);
    expect(csv).not.toContain("+15%");
    expect(csv).not.toContain("MD");
    expect(csv).not.toContain("ago");
  });
});

const queries = vi.hoisted(() => ({
  season: { findFirst: vi.fn() },
  player: { findMany: vi.fn() },
  teamSession: { findMany: vi.fn() },
  dailyEntry: { findMany: vi.fn() },
}));

vi.mock("@repo/database", () => ({ database: queries }));

it("exports both weeks of the active-roster sheet and excludes archived RPE", async () => {
  const first = new Date("2026-08-09");
  const second = new Date("2026-08-10");
  queries.season.findFirst.mockResolvedValue({
    startDate: first,
    endDate: second,
  });
  queries.player.findMany.mockImplementation(async ({ where }) =>
    [
      { id: "ana", name: "Ana", isArchived: false },
      { id: "bea", name: "Bea", isArchived: true },
    ].filter(
      (player) => player.isArchived === (where.isArchived ?? player.isArchived)
    )
  );
  queries.teamSession.findMany.mockResolvedValue(
    [first, second].map((startsAt) => ({
      type: "TRAINING",
      sharedMinutes: 80,
      startsAt,
    }))
  );
  queries.dailyEntry.findMany.mockResolvedValue([
    { playerId: "ana", date: first, rpe: 5 },
    { playerId: "ana", date: second, rpe: 0 },
    { playerId: "bea", date: second, rpe: 10 },
  ]);

  const sheet = await loadMicrocycleSheet(
    "team-1",
    "season-1",
    "Europe/Madrid"
  );
  expect.assert(sheet);
  const rows = formatCargaMicrocycleCsv(sheet).slice(1).trimEnd().split("\r\n");
  expect(rows[0]?.split(";").slice(1)).toEqual([
    "Microciclo 1",
    "",
    "",
    "",
    "",
    "",
    "",
    "Microciclo 2",
    "",
    "",
    "",
    "",
    "",
    "",
  ]);
  expect(rows[1]?.split(";").slice(7, 9)).toEqual(["2026-08-09", "2026-08-10"]);
  expect(rows[2]?.split(";").slice(6, 10)).toEqual(["", "5", "0", ""]);
  expect(rows[2]?.split(";")[0]).toBe("Ana");
  expect(rows[3]?.split(";")[0]).toBe("Tiempo");
  expect(rows.at(-1)?.split(";").slice(1)).toEqual([
    "400",
    "",
    "",
    "",
    "",
    "",
    "",
    "0",
    "",
    "",
    "",
    "",
    "",
    "",
  ]);
});
