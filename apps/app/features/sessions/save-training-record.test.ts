import { beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  sessionFindFirst: vi.fn(),
  sessionUpdate: vi.fn(),
  playerFindMany: vi.fn(),
  attendanceUpsert: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: stubs.revalidatePath }));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: stubs.getCurrentStaffContext,
}));

vi.mock("@repo/database", () => ({
  database: {
    teamSession: {
      findFirst: stubs.sessionFindFirst,
      update: stubs.sessionUpdate,
    },
    player: { findMany: stubs.playerFindMany },
    sessionAttendance: { upsert: stubs.attendanceUpsert },
    $transaction: stubs.transaction,
  },
}));

import { saveTrainingRecord } from "./actions/session-actions";

const training = {
  id: "session-1",
  teamId: "team-1",
  type: "TRAINING",
  status: "SCHEDULED",
};

const ana = {
  playerId: "ana",
  status: "PRESENT" as const,
  minutesPlayed: 45,
};
const input = { sessionId: "session-1", sharedMinutes: 80, players: [ana] };

beforeEach(() => {
  vi.resetAllMocks();
  stubs.getCurrentStaffContext.mockResolvedValue({
    teams: [{ id: "team-1" }, { id: "team-2" }],
  });
  stubs.sessionFindFirst.mockResolvedValue(training);
  stubs.playerFindMany.mockResolvedValue([{ id: "ana" }]);
});

describe("saveTrainingRecord", () => {
  it("writes team minutes and attendance in one transaction, keeping notes", async () => {
    const result = await saveTrainingRecord(input);

    expect(result).toEqual({ success: true, sessionId: "session-1" });
    expect(stubs.sessionFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "session-1", teamId: { in: ["team-1", "team-2"] } },
      })
    );
    expect(stubs.sessionUpdate).toHaveBeenCalledWith({
      where: { id: "session-1" },
      data: { sharedMinutes: 80 },
    });
    expect(stubs.attendanceUpsert.mock.lastCall?.[0].update).toStrictEqual({
      status: "PRESENT",
      minutesPlayed: 45,
      markedAt: expect.any(Date),
    });
    expect(stubs.transaction).toHaveBeenCalledTimes(1);
    expect(stubs.transaction.mock.lastCall?.[0]).toHaveLength(2);
  });

  it("leaves the stored team minutes alone when none are sent", async () => {
    const result = await saveTrainingRecord({ ...input, sharedMinutes: null });

    expect(result.success).toBe(true);
    expect(stubs.sessionUpdate).not.toHaveBeenCalled();
    expect(stubs.attendanceUpsert).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "a player outside the roster",
      { ...input, players: [ana, { ...ana, playerId: "intruder" }] },
      training,
      "Hay jugadores que no son del equipo",
    ],
    [
      "a repeated player",
      { ...input, players: [ana, ana] },
      training,
      "Un jugador no puede repetirse",
    ],
    [
      "a match",
      input,
      { ...training, type: "MATCH" },
      "Un partido no usa minutos de equipo.",
    ],
    [
      "a cancelled session",
      input,
      { ...training, status: "CANCELLED" },
      "Sesión no encontrada.",
    ],
    [
      "team minutes above 300",
      { ...input, sharedMinutes: 301 },
      training,
      "Datos no válidos",
    ],
  ])("rejects %s and writes nothing", async (_case, payload, session, error) => {
    stubs.sessionFindFirst.mockResolvedValue(session);

    expect(await saveTrainingRecord(payload)).toEqual({
      success: false,
      error,
    });
    expect(stubs.transaction).not.toHaveBeenCalled();
    expect(stubs.sessionUpdate).not.toHaveBeenCalled();
    expect(stubs.attendanceUpsert).not.toHaveBeenCalled();
  });
});
