import { beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  sessionFindFirst: vi.fn(),
  playerFindMany: vi.fn(),
  lineupUpsert: vi.fn(),
  playerDeleteMany: vi.fn(),
  playerCreateMany: vi.fn(),
  subDeleteMany: vi.fn(),
  subCreateMany: vi.fn(),
  attendanceUpsert: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: stubs.revalidatePath,
}));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: stubs.getCurrentStaffContext,
}));

vi.mock("@repo/database", () => ({
  database: {
    teamSession: { findFirst: stubs.sessionFindFirst },
    player: { findMany: stubs.playerFindMany },
    $transaction: stubs.transaction,
  },
}));

import { saveMatchLineup } from "./actions";

const starters = Array.from({ length: 11 }, (_, index) => `p${index}`);

type SavedLineup = Parameters<typeof saveMatchLineup>[0];

type LineupTx = {
  matchLineup: { upsert: typeof stubs.lineupUpsert };
  matchLineupPlayer: {
    deleteMany: typeof stubs.playerDeleteMany;
    createMany: typeof stubs.playerCreateMany;
  };
  matchSubstitution: {
    deleteMany: typeof stubs.subDeleteMany;
    createMany: typeof stubs.subCreateMany;
  };
  sessionAttendance: { upsert: typeof stubs.attendanceUpsert };
};

function lineupInput(minute?: number): SavedLineup {
  const playerInId: string | null = "bench-1";
  return {
    sessionId: "session-1",
    formation: "F_4_4_2",
    starterIds: starters,
    benchIds: minute === undefined ? [] : ["bench-1"],
    substitutions:
      minute === undefined ? [] : [{ minute, playerOutId: "p0", playerInId }],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  stubs.getCurrentStaffContext.mockResolvedValue({
    teams: [{ id: "team-1" }],
  });
  stubs.sessionFindFirst.mockResolvedValue({
    id: "session-1",
    teamId: "team-1",
    type: "MATCH",
    status: "SCHEDULED",
  });
  stubs.playerFindMany.mockImplementation(
    async (query: { where: { id: { in: string[] } } }) =>
      query.where.id.in.map((id) => ({ id }))
  );
  stubs.lineupUpsert.mockResolvedValue({ id: "lineup-1" });
  stubs.transaction.mockImplementation(
    async (run: (tx: LineupTx) => Promise<void>) => {
      await run({
        matchLineup: { upsert: stubs.lineupUpsert },
        matchLineupPlayer: {
          deleteMany: stubs.playerDeleteMany,
          createMany: stubs.playerCreateMany,
        },
        matchSubstitution: {
          deleteMany: stubs.subDeleteMany,
          createMany: stubs.subCreateMany,
        },
        sessionAttendance: { upsert: stubs.attendanceUpsert },
      });
    }
  );
});

describe("saveMatchLineup", () => {
  it("writes the lineup and 95 minutes without stoppage or extra time", async () => {
    const result = await saveMatchLineup(lineupInput());

    expect(result).toEqual({ success: true });
    expect(stubs.lineupUpsert).toHaveBeenCalledWith({
      where: { teamSessionId: "session-1" },
      create: { teamSessionId: "session-1", formation: "F_4_4_2" },
      update: { formation: "F_4_4_2" },
    });
    expect(stubs.attendanceUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          playerId: "p0",
          minutesPlayed: 95,
        }),
      })
    );
  });

  it("rejects a change after minute 90 and does not write", async () => {
    const result = await saveMatchLineup(lineupInput(91));

    expect(result).toEqual({ success: false, error: "Alineación no válida" });
    expect(stubs.transaction).not.toHaveBeenCalled();
  });
});
