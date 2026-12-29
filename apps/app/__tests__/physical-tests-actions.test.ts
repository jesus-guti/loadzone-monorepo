import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  playerFindFirst: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
  resultFindFirst: vi.fn(),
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
      findFirst: stubs.resultFindFirst,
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
  sessionId: "session-1",
  date: "2026-12-23",
  playerId: "player-1",
  kind: "CMJ",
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
  stubs.sessionFindFirst.mockResolvedValue({
    startsAt: new Date("2026-12-23T17:00:00.000Z"),
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function writes() {
  return [...stubs.upsert.mock.calls, ...stubs.deleteMany.mock.calls];
}

describe("savePhysicalTestResult", () => {
  it("upserts one result per player, test and the session's day", async () => {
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
    expect(stubs.sessionFindFirst).toHaveBeenCalledWith({
      where: {
        id: "session-1",
        teamId: "team-1",
        status: { not: "CANCELLED" },
        physicalTests: { some: { kind: "CMJ" } },
      },
      select: { startsAt: true },
    });
    expect(stubs.revalidatePath.mock.calls).toEqual([
      ["/tests"],
      ["/players/player-1"],
      ["/sessions/session-1"],
    ]);
  });

  it("stores the team's day of a session that is still the day before in UTC", async () => {
    vi.stubEnv("TZ", "UTC");
    stubs.sessionFindFirst.mockResolvedValue({
      startsAt: new Date("2026-12-15T23:30:00.000Z"),
    });
    expect(
      await savePhysicalTestResult({ ...input, date: "2026-12-16" })
    ).toEqual({ success: true });
    expect(stubs.upsert.mock.calls[0][0].create).toEqual({
      playerId: "player-1",
      kind: "CMJ",
      date: new Date("2026-12-16T00:00:00.000Z"),
      attempts: [34.5, 35],
    });
  });

  it.each([
    [[34.5, 35]],
    [[]],
  ])("writes nothing for %j once the session has moved to another day", async (attempts) => {
    stubs.sessionFindFirst.mockResolvedValue({
      startsAt: new Date("2026-12-22T17:00:00.000Z"),
    });
    expect(await savePhysicalTestResult({ ...input, attempts })).toEqual({
      success: false,
      error: "La sesión ha cambiado de día. Recarga la página.",
    });
    expect(writes()).toEqual([]);
  });

  it("refuses a session outside the team, cancelled or without the test", async () => {
    stubs.sessionFindFirst.mockResolvedValue(null);
    expect(await savePhysicalTestResult(input)).toEqual({
      success: false,
      error: "Sesión no encontrada.",
    });
    expect(stubs.sessionFindFirst.mock.calls[0][0].where).toEqual({
      id: "session-1",
      teamId: "team-1",
      status: { not: "CANCELLED" },
      physicalTests: { some: { kind: "CMJ" } },
    });
    expect(writes()).toEqual([]);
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

  it("refuses a session after today in the team timezone", async () => {
    stubs.sessionFindFirst.mockResolvedValue({
      startsAt: new Date("2026-12-24T17:00:00.000Z"),
    });
    expect(
      await savePhysicalTestResult({ ...input, date: "2026-12-24" })
    ).toEqual({
      success: false,
      error: "La fecha no puede ser futura.",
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

  const unmark = { ...plan, planned: false };
  const startsAt = new Date("2026-12-23T17:00:00.000Z");

  it("plans a test in a session of the active team", async () => {
    expect(await setSessionTest(plan)).toEqual({ success: true });
    expect(stubs.sessionFindFirst).toHaveBeenCalledWith({
      where: { id: "session-1", teamId: "team-1" },
      select: { startsAt: true },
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

  it("takes a test without results out of the session", async () => {
    stubs.sessionFindFirst
      .mockResolvedValueOnce({ startsAt })
      .mockResolvedValueOnce(null);
    stubs.resultFindFirst.mockResolvedValue(null);
    expect(await setSessionTest(unmark)).toEqual({ success: true });
    expect(stubs.planDeleteMany).toHaveBeenCalledWith({ where: planKey });
    expect(stubs.planUpsert).not.toHaveBeenCalled();
  });

  it("refuses to take out a test whose results would be orphaned", async () => {
    stubs.sessionFindFirst
      .mockResolvedValueOnce({ startsAt })
      .mockResolvedValueOnce(null);
    stubs.resultFindFirst.mockResolvedValue({ id: "result-1" });

    expect(await setSessionTest(unmark)).toEqual({
      success: false,
      error: "Borra antes sus resultados para quitar este test.",
    });
    expect(stubs.resultFindFirst).toHaveBeenCalledWith({
      where: {
        kind: "CMJ",
        date: new Date("2026-12-23T00:00:00.000Z"),
        player: { teamId: "team-1", isArchived: false },
      },
      select: { id: true },
    });
    expect(stubs.sessionFindFirst).toHaveBeenLastCalledWith({
      where: {
        id: { not: "session-1" },
        teamId: "team-1",
        status: { not: "CANCELLED" },
        startsAt: {
          gte: new Date("2026-12-22T23:00:00.000Z"),
          lt: new Date("2026-12-23T23:00:00.000Z"),
        },
        physicalTests: { some: { kind: "CMJ" } },
      },
      select: { id: true },
    });
    expect(stubs.planDeleteMany).not.toHaveBeenCalled();
  });

  it("takes out a test with results when another session that day has it", async () => {
    stubs.sessionFindFirst
      .mockResolvedValueOnce({ startsAt })
      .mockResolvedValueOnce({ id: "session-2" });
    stubs.resultFindFirst.mockResolvedValue({ id: "result-1" });

    expect(await setSessionTest(unmark)).toEqual({ success: true });
    expect(stubs.planDeleteMany).toHaveBeenCalledWith({ where: planKey });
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
