import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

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
import type { SubstitutionInput } from "./derive";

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

// Vercel runs the server in UTC: a match typed as 17:00 is stored as 17:00Z.
const originalTimeZone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "UTC";
});
afterAll(() => {
  process.env.TZ = originalTimeZone;
});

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
    startsAt: new Date("2020-01-01T12:00:00.000Z"),
    team: { timezone: "Europe/Madrid" },
    lineup: null,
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

  it("rejects a new change before kickoff and allows the same list", async () => {
    const stored = new Date("2026-12-13T17:00:00.000Z");
    const before = new Date("2026-12-13T15:59:00.000Z");
    const saved: SubstitutionInput = {
      minute: 60,
      playerOutId: "p0",
      playerInId: "bench-1",
    };
    stubs.sessionFindFirst.mockResolvedValue({
      id: "session-1",
      teamId: "team-1",
      type: "MATCH",
      status: "SCHEDULED",
      startsAt: stored,
      team: { timezone: "Europe/Madrid" },
      lineup: { substitutions: [saved] },
    });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(before);
    try {
      const rejected = await saveMatchLineup(lineupInput(70));
      expect(rejected).toEqual({
        success: false,
        error: "Los cambios se pueden anotar desde las 17:00",
      });
      expect(stubs.transaction).not.toHaveBeenCalled();

      const kept = await saveMatchLineup({
        ...lineupInput(),
        benchIds: ["bench-1"],
        substitutions: [saved],
      });
      expect(kept).toEqual({ success: true });
      expect(stubs.transaction).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["winter (CET)", "2026-12-13T17:00:00.000Z", "2026-12-13T16:00:00.000Z"],
    ["summer (CEST)", "2026-06-13T17:00:00.000Z", "2026-06-13T15:00:00.000Z"],
  ])("opens changes at 17:00 Madrid in %s, not before", async (_season, storedIso, kickoffIso) => {
    const kickoff = new Date(kickoffIso);
    stubs.sessionFindFirst.mockResolvedValue({
      id: "session-1",
      teamId: "team-1",
      type: "MATCH",
      status: "SCHEDULED",
      startsAt: new Date(storedIso),
      team: { timezone: "Europe/Madrid" },
      lineup: null,
    });

    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(kickoff.getTime() - 60_000));
      const early = await saveMatchLineup(lineupInput(60));
      expect(early).toEqual({
        success: false,
        error: "Los cambios se pueden anotar desde las 17:00",
      });

      vi.setSystemTime(kickoff);
      const atKickoff = await saveMatchLineup(lineupInput(60));
      expect(atKickoff).toEqual({ success: true });

      vi.setSystemTime(new Date(kickoff.getTime() + 60_000));
      const after = await saveMatchLineup(lineupInput(60));
      expect(after).toEqual({ success: true });
      expect(stubs.transaction).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves the lineup before kickoff when the changes are untouched", async () => {
    const kickoff = new Date("2026-12-13T17:00:00.000Z");
    stubs.sessionFindFirst.mockResolvedValue({
      id: "session-1",
      teamId: "team-1",
      type: "MATCH",
      status: "SCHEDULED",
      startsAt: kickoff,
      team: { timezone: "Europe/Madrid" },
      lineup: null,
    });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(kickoff.getTime() - 60_000));
    try {
      const result = await saveMatchLineup(lineupInput());
      expect(result).toEqual({ success: true });
      expect(stubs.lineupUpsert).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
