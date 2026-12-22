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
  update: vi.fn(),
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
    teamSession: { findFirst: stubs.sessionFindFirst, update: stubs.update },
    player: { findMany: stubs.playerFindMany },
    $transaction: stubs.transaction,
  },
}));

import { saveMatchLineup, saveSharedMinutes } from "@/features/minutes/actions";
import type { SubstitutionInput } from "@/features/minutes/derive";
import { totalMatchMinutesByPlayer } from "@/features/players/total-match-minutes";
import { setSessionDuration } from "@/features/sessions/actions/set-session-duration";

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
    activeTeam: { id: "team-1" },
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
  const empty = { players: [], substitutions: [] };
  stubs.lineupUpsert.mockResolvedValue({ id: "lineup-1", ...empty });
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
      include: { players: true, substitutions: true },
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

it("keeps duration and shared training minutes independent on readback", async () => {
  const sessionId = "session-1";
  const minutes = { durationMinutes: 45, sharedMinutes: 30 };
  const session = { id: sessionId, type: "TRAINING", ...minutes };
  stubs.sessionFindFirst.mockResolvedValue(session);
  stubs.update.mockImplementation(({ where, data }) => {
    expect(where.id).toBe(sessionId);
    return Object.assign(session, data);
  });
  const duration = await setSessionDuration({ sessionId, durationMinutes: 80 });
  expect(duration.success).toBe(true);
  expect(session).toMatchObject({ durationMinutes: 80, sharedMinutes: 30 });
  const shared = await saveSharedMinutes({ sessionId, sharedMinutes: 60 });
  expect(shared.success).toBe(true);
  expect(session).toMatchObject({ durationMinutes: 80, sharedMinutes: 60 });
});

it("reconciles derived minutes across lineup edits, rollback and retry", async () => {
  const manual = { playerId: "p0", status: "ABSENT", notes: "Excused" };
  type Row = { playerId: string; minutesPlayed: number | null };
  let state = {
    players: [] as { playerId: string; role: string }[],
    substitutions: [] as SubstitutionInput[],
    rows: {} as Record<string, Row>,
  };
  function table<T>(rows: T[]) {
    return {
      deleteMany: () => rows.splice(0),
      createMany: ({ data }: { data: T[] }) => rows.push(...data),
    };
  }
  const commit = vi.fn();
  stubs.transaction.mockImplementation(async (run) => {
    const draft = structuredClone(state);
    const { rows } = draft;
    await run({
      matchLineup: { upsert: () => ({ id: "lineup-1", ...state }) },
      matchLineupPlayer: table(draft.players),
      matchSubstitution: table(draft.substitutions),
      sessionAttendance: {
        upsert: vi.fn(({ create, update }) => {
          const old = rows[create.playerId];
          rows[create.playerId] = old ? { ...old, ...update } : create;
        }),
        updateMany: vi.fn(({ where, data }) => {
          const row = rows[where.playerId];
          if (
            where.teamSessionId === "session-1" &&
            row?.minutesPlayed === where.minutesPlayed
          ) {
            Object.assign(row, data);
          }
        }),
      },
    });
    await commit();
    state = draft;
  });
  const save = async (input: SavedLineup) => {
    expect(await saveMatchLineup(input)).toEqual({ success: true });
  };
  const total = () => {
    const rows = Object.values(state.rows).map((row) => ({
      ...row,
      sessionType: "MATCH" as const,
      sessionStatus: "SCHEDULED" as const,
      startsAt: new Date("2020-01-01T12:00Z"),
    }));
    const day = "2020-01-01";
    const season = { startDate: day, endDate: day, timeZone: "UTC" };
    const ids = Object.keys(state.rows);
    const totals = totalMatchMinutesByPlayer(ids, rows, season);
    return Object.values(totals).reduce((a, b) => a + b, 0);
  };
  const starterIds = ["B", ...starters.slice(1)];
  const replacement = { ...lineupInput(), starterIds };
  await save(lineupInput());
  expect(total()).toBe(1045);
  Object.assign(state.rows.p0, manual);
  await save(replacement);
  expect(total()).toBe(1045);
  expect(state.rows.p0).toMatchObject({ ...manual, minutesPlayed: null });
  expect(state.players.map((p) => p.playerId)).toEqual(starterIds);
  const ids = Object.keys(state.rows);
  const credited = ids.filter((id) => state.rows[id].minutesPlayed !== null);
  expect(new Set(credited)).toEqual(new Set(starterIds));
  await save({ ...replacement, benchIds: ["bench-1"] });
  expect(state.rows["bench-1"].minutesPlayed).toBe(0);
  await save(replacement);
  expect(state.rows["bench-1"].minutesPlayed).toBeNull();
  await save(lineupInput());
  expect(state.rows.p0).toMatchObject({ ...manual, minutesPlayed: 95 });
  await save(lineupInput(60));
  expect(state.rows.p0.minutesPlayed).toBe(60);
  expect(state.rows["bench-1"].minutesPlayed).toBe(35);
  expect(total()).toBe(1045);
  const red = { minute: 70, playerOutId: "p0", playerInId: null };
  await save({ ...lineupInput(), substitutions: [red] });
  expect(total()).toBe(1020);
  expect(state.rows["bench-1"].minutesPlayed).toBeNull();
  const before = structuredClone(state);
  commit.mockRejectedValueOnce(new Error("commit failed"));
  const log = vi.spyOn(console, "error").mockImplementationOnce(vi.fn());
  const failed = await saveMatchLineup(replacement);
  log.mockRestore();
  expect(failed.success).toBe(false);
  expect(state).toEqual(before);
  await save(replacement);
  expect(total()).toBe(1045);
  state.rows.B.minutesPlayed = 42;
  state.rows.other = { ...manual, playerId: "other", minutesPlayed: 95 };
  await save(lineupInput());
  expect(state.rows.B.minutesPlayed).toBe(42);
  expect(state.rows.other.minutesPlayed).toBe(95);
});
