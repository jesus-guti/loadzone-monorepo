import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  playerFindFirst: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
  sessionFindFirst: vi.fn(),
  planUpsert: vi.fn(),
  planDeleteMany: vi.fn(),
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
    teamSession: { findFirst: stubs.sessionFindFirst },
    sessionPhysicalTest: {
      upsert: stubs.planUpsert,
      deleteMany: stubs.planDeleteMany,
    },
  },
}));

import {
  savePhysicalTestResult,
  setSessionTest,
} from "@/features/physical-tests/actions";

const input = {
  playerId: "player-1",
  kind: "CMJ",
  date: "2026-12-23",
  attempts: [34.5, 35],
} satisfies Parameters<typeof savePhysicalTestResult>[0];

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
  it("upserts one result per player, test and day", async () => {
    expect(await savePhysicalTestResult(input)).toEqual({ success: true });
    expect(stubs.upsert).toHaveBeenCalledWith({
      where: { playerId_kind_date: key },
      create: { ...key, attempts: [34.5, 35] },
      update: { attempts: [34.5, 35] },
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

  it("deletes the result when every attempt is cleared", async () => {
    expect(await savePhysicalTestResult({ ...input, attempts: [] })).toEqual({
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
    [[34, 101], "Entre 5,0 y 100,0 cm"],
    [[34.55], "Máximo 1 decimal"],
    [[34, 35, 36, 37], "Máximo 3 intentos"],
  ])("refuses the attempts %j", async (attempts, error) => {
    expect(await savePhysicalTestResult({ ...input, attempts })).toEqual({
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

describe("setSessionTest", () => {
  const plan = { sessionId: "session-1", kind: "CMJ", planned: true } as const;
  const planKey = { teamSessionId: "session-1", kind: "CMJ" };

  beforeEach(() => {
    stubs.sessionFindFirst.mockResolvedValue({ id: "session-1" });
  });

  it("plans a test in a session of the active team", async () => {
    expect(await setSessionTest(plan)).toEqual({ success: true });
    expect(stubs.sessionFindFirst).toHaveBeenCalledWith({
      where: { id: "session-1", teamId: "team-1" },
      select: { id: true },
    });
    expect(stubs.planUpsert).toHaveBeenCalledWith({
      where: { teamSessionId_kind: planKey },
      create: planKey,
      update: {},
    });
    expect(stubs.revalidatePath.mock.calls).toEqual([
      ["/tests"],
      ["/sessions", "layout"],
    ]);
  });

  it("takes a test out of the session", async () => {
    expect(await setSessionTest({ ...plan, planned: false })).toEqual({
      success: true,
    });
    expect(stubs.planDeleteMany).toHaveBeenCalledWith({ where: planKey });
    expect(stubs.planUpsert).not.toHaveBeenCalled();
  });

  it("refuses a session outside the active team", async () => {
    stubs.sessionFindFirst.mockResolvedValue(null);
    expect(await setSessionTest(plan)).toEqual({
      success: false,
      error: "Sesión no encontrada.",
    });
    expect(stubs.planUpsert).not.toHaveBeenCalled();
  });
});
