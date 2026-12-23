import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  playerFindFirst: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: stubs.revalidatePath }));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: stubs.getCurrentStaffContext,
}));
vi.mock("@repo/database", () => ({
  database: {
    player: { findFirst: stubs.playerFindFirst },
    physicalTestResult: {
      upsert: stubs.upsert,
      deleteMany: stubs.deleteMany,
    },
  },
}));

import { savePhysicalTestResult } from "@/features/physical-tests/actions";

const input = {
  playerId: "player-1",
  kind: "CMJ",
  date: "2026-12-23",
  value: 34.5,
} as const;

const key = {
  playerId: "player-1",
  kind: "CMJ",
  date: new Date("2026-12-23T00:00:00.000Z"),
};

beforeEach(() => {
  vi.clearAllMocks();
  // 00:30 on 23 December in Madrid, still the 22nd in UTC.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T23:30:00.000Z"));
  stubs.getCurrentStaffContext.mockResolvedValue({
    activeTeam: { id: "team-1", timezone: "Europe/Madrid" },
  });
  stubs.playerFindFirst.mockResolvedValue({ id: "player-1" });
});

afterEach(() => {
  vi.useRealTimers();
});

function writes() {
  return [...stubs.upsert.mock.calls, ...stubs.deleteMany.mock.calls];
}

describe("savePhysicalTestResult", () => {
  it("upserts one value per player, test and day", async () => {
    expect(await savePhysicalTestResult(input)).toEqual({ success: true });
    expect(stubs.upsert).toHaveBeenCalledWith({
      where: { playerId_kind_date: key },
      create: { ...key, value: 34.5 },
      update: { value: 34.5 },
    });
    expect(stubs.playerFindFirst).toHaveBeenCalledWith({
      where: { id: "player-1", teamId: "team-1", isArchived: false },
      select: { id: true },
    });
    expect(stubs.revalidatePath.mock.calls).toEqual([
      ["/tests"],
      ["/players/player-1"],
    ]);
  });

  it("deletes the result when the value is cleared", async () => {
    expect(await savePhysicalTestResult({ ...input, value: null })).toEqual({
      success: true,
    });
    expect(stubs.deleteMany).toHaveBeenCalledWith({ where: key });
    expect(stubs.upsert).not.toHaveBeenCalled();
  });

  it("refuses a player outside the active team", async () => {
    stubs.playerFindFirst.mockResolvedValue(null);
    expect(await savePhysicalTestResult(input)).toEqual({
      success: false,
      error: "Jugador no encontrado.",
    });
    expect(writes()).toEqual([]);
  });

  it("refuses a day after today in the team timezone", async () => {
    expect(
      await savePhysicalTestResult({ ...input, date: "2026-12-24" })
    ).toEqual({ success: false, error: "La fecha no puede ser futura." });
    expect(writes()).toEqual([]);
  });

  it.each([
    "2026-02-30",
    "2026-13-01",
    "23/12/2026",
  ])("refuses %s as a date", async (date) => {
    expect(await savePhysicalTestResult({ ...input, date })).toEqual({
      success: false,
      error: "Resultado no válido.",
    });
    expect(writes()).toEqual([]);
  });

  it.each([
    [101, "Entre 5,0 y 100,0 cm"],
    [34.55, "Máximo 1 decimal"],
  ])("refuses the value %s", async (value, error) => {
    expect(await savePhysicalTestResult({ ...input, value })).toEqual({
      success: false,
      error,
    });
    expect(writes()).toEqual([]);
  });

  it("refuses a caller without a staff team", async () => {
    stubs.getCurrentStaffContext.mockResolvedValue(null);
    expect(await savePhysicalTestResult(input)).toEqual({
      success: false,
      error: "No hay un equipo activo.",
    });
    expect(writes()).toEqual([]);
  });

  it("reports a failed write", async () => {
    stubs.upsert.mockRejectedValueOnce(new Error("down"));
    const log = vi.spyOn(console, "error").mockImplementationOnce(vi.fn());
    expect(await savePhysicalTestResult(input)).toEqual({
      success: false,
      error: "No se pudo guardar. Vuelve a intentarlo.",
    });
    log.mockRestore();
  });
});
