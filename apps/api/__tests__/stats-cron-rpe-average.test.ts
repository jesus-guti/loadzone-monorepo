import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { determineRiskLevel } from "../../../packages/database/risk";
import { GET } from "../app/cron/stats/route";

const db = vi.hoisted(() => ({
  season: { findMany: vi.fn() },
  player: { findMany: vi.fn() },
  dailyEntry: { findUnique: vi.fn(), findMany: vi.fn() },
  playerDailyStats: { upsert: vi.fn() },
}));

vi.mock("@repo/database", () => ({ database: db, determineRiskLevel }));

const now = new Date(2026, 2, 31, 12);
const today = new Date(2026, 2, 31);
const days = Array.from({ length: 31 }, (_, i) => new Date(2026, 2, i + 2));
type Entry = {
  playerId: string;
  date: Date;
  rpe: number | null;
  recovery: number | null;
  duration: number | null;
  teamSession: {
    id: string;
    type: "MATCH" | "TRAINING";
    sharedMinutes: number | null;
    attendance: { playerId: string; minutesPlayed: number | null }[];
  } | null;
};

const flatRows: Entry[] = days.map((date, index) => ({
  playerId: "player",
  date,
  rpe: 1,
  recovery: 1,
  duration: 2,
  teamSession: {
    id: `session-${index}`,
    type: "MATCH",
    sharedMinutes: 3,
    attendance: [{ playerId: "player", minutesPlayed: 1 }],
  },
}));

function dbDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function selectEntry(row: Entry, playerId?: string | { in: string[] }): Entry {
  return {
    ...row,
    date: new Date(dbDateKey(row.date)),
    teamSession: row.teamSession && {
      ...row.teamSession,
      attendance: row.teamSession.attendance.filter((attendance) =>
        typeof playerId === "string"
          ? attendance.playerId === playerId
          : !playerId || playerId.in.includes(attendance.playerId)
      ),
    },
  };
}

async function statsFor(rows: Entry[]) {
  db.dailyEntry.findMany.mockImplementation(({ where, select }) => {
    const { gte, lte } = where.date;
    return rows
      .filter(
        (row) =>
          (typeof where.playerId === "string"
            ? row.playerId === where.playerId
            : where.playerId.in.includes(row.playerId)) &&
          dbDateKey(row.date) >= dbDateKey(gte) &&
          dbDateKey(row.date) <= dbDateKey(lte) &&
          (!where.rpe || row.rpe !== null) &&
          (!where.recovery || row.recovery !== null)
      )
      .map((row) =>
        selectEntry(row, select.teamSession?.select.attendance?.where?.playerId)
      );
  });
  db.dailyEntry.findUnique.mockImplementation(({ where, select }) => {
    const { date, playerId } = where.playerId_date;
    const row = rows.find(
      (entry) =>
        entry.playerId === playerId && dbDateKey(entry.date) === dbDateKey(date)
    );
    return row
      ? selectEntry(row, select.teamSession.select.attendance.where.playerId)
      : null;
  });
  const response = await GET(
    new Request("http://localhost/cron/stats", {
      headers: { authorization: "Bearer test-secret" },
    })
  );
  return {
    status: response.status,
    result: await response.json(),
    writes: db.playerDailyStats.upsert.mock.calls.map(([args]) => args),
  };
}

describe("stats cron date windows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.useFakeTimers({ now });
    db.season.findMany.mockResolvedValue([{ id: "season", teamId: "team" }]);
    db.player.findMany.mockResolvedValue([{ id: "player" }]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("counts exactly 7 and 28 civil dates including today", async () => {
    const { writes } = await statsFor(flatRows);
    expect(writes[0].create).toMatchObject({
      srpe: 1,
      acuteLoad: 7,
      chronicLoad: 7,
      acwr: 1,
    });
  });

  it("leaves a reported 0 out of the 7-day mean", async () => {
    const rows = [6, 0, 8].map((rpe, i) => ({ ...flatRows[23 + 3 * i], rpe }));
    const { writes } = await statsFor(rows);
    expect(writes[0].create).toMatchObject({ rpeAvg7d: 7, acuteLoad: 14 });
  });

  it("is null when every report in the window is 0", async () => {
    const rows = flatRows.slice(28, 30).map((row) => ({ ...row, rpe: 0 }));
    const { writes } = await statsFor(rows);
    expect(writes[0].create).toMatchObject({ rpeAvg7d: null, acwr: null });
  });

  it("preserves exact stats and visit order for overlapping seasons and an empty team", async () => {
    db.season.findMany.mockResolvedValue([
      { id: "season-one", teamId: "team" },
      { id: "empty-season", teamId: "empty-team" },
      { id: "season-two", teamId: "team" },
    ]);
    db.player.findMany.mockImplementation(({ where }) =>
      where.teamId === "team" ? [{ id: "player" }, { id: "other" }] : []
    );
    const match = {
      id: "match",
      type: "MATCH",
      sharedMinutes: 99,
      attendance: [
        { playerId: "outside-team", minutesPlayed: 98 },
        { playerId: "other", minutesPlayed: null },
        { playerId: "player", minutesPlayed: 20 },
      ],
    } as const;
    const { status, result, writes } = await statsFor([
      {
        playerId: "player",
        date: today,
        rpe: 5,
        recovery: null,
        duration: 10,
        teamSession: { ...match, attendance: [...match.attendance] },
      },
      {
        playerId: "other",
        date: today,
        rpe: 0,
        recovery: null,
        duration: 30,
        teamSession: { ...match, attendance: [...match.attendance] },
      },
      {
        playerId: "player",
        date: days[23],
        rpe: null,
        recovery: 0,
        duration: null,
        teamSession: null,
      },
      {
        playerId: "player",
        date: days[24],
        rpe: 2,
        recovery: 6,
        duration: 10,
        teamSession: {
          id: "training",
          type: "TRAINING",
          sharedMinutes: 50,
          attendance: [{ playerId: "player", minutesPlayed: 15 }],
        },
      },
      { ...flatRows[22], rpe: 3, recovery: 8, duration: 10, teamSession: null },
      { ...flatRows[2], rpe: 4, teamSession: null },
      { ...flatRows[1], rpe: 99 },
      { ...flatRows[30], rpe: 99 },
    ]);

    expect(status).toBe(200);
    expect(result).toEqual({ success: true, processed: 4, seasons: 3 });
    const first = {
      srpe: 100,
      acuteLoad: 200,
      chronicLoad: 59.5,
      acwr: 200 / 59.5,
      tqrAvg7d: 3,
      rpeAvg7d: 3.5,
      riskLevel: "CRITICAL",
    };
    const other = {
      srpe: 0,
      acuteLoad: 0,
      chronicLoad: 0,
      acwr: null,
      tqrAvg7d: null,
      rpeAvg7d: null,
      riskLevel: "LOW",
    };
    expect(writes).toEqual(
      ["season-one", "season-two"].flatMap((seasonId) =>
        (["player", "other"] as const).map((playerId) => {
          const values = playerId === "player" ? first : other;
          return {
            where: { playerId_date: { playerId, date: today } },
            create: { date: today, playerId, seasonId, ...values },
            update: { ...values, computedAt: now },
          };
        })
      )
    );
  });

  it("writes nothing for a season with an empty roster", async () => {
    db.player.findMany.mockResolvedValue([]);
    expect(await statsFor(flatRows)).toEqual({
      status: 200,
      result: { success: true, processed: 0, seasons: 1 },
      writes: [],
    });
    expect(db.dailyEntry.findMany).not.toHaveBeenCalled();
    expect(db.dailyEntry.findUnique).not.toHaveBeenCalled();
  });

  it("uses a fixed read budget for 1 or 20 players and opens a second batch at 101", async () => {
    const counts: number[] = [];
    for (const size of [1, 20, 101]) {
      vi.clearAllMocks();
      const players = Array.from({ length: size }, (_, i) => ({
        id: `player-${i}`,
      }));
      db.player.findMany.mockResolvedValue(players);
      const { status, result, writes } = await statsFor(
        players.map(({ id }) => ({
          playerId: id,
          date: today,
          rpe: 5,
          recovery: null,
          duration: 10,
          teamSession: null,
        }))
      );
      expect(status).toBe(200);
      expect(result).toEqual({ success: true, processed: size, seasons: 1 });
      expect(writes.map(({ create }) => create.srpe)).toEqual(
        Array.from({ length: size }, () => 50)
      );
      counts.push(
        db.season.findMany.mock.calls.length +
          db.player.findMany.mock.calls.length +
          db.dailyEntry.findUnique.mock.calls.length +
          db.dailyEntry.findMany.mock.calls.length
      );
    }
    expect(counts).toEqual([3, 3, 4]);
  });
});
