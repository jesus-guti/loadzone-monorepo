import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/cron/stats/route";

const db = vi.hoisted(() => ({
  season: { findMany: vi.fn() },
  player: { findMany: vi.fn() },
  dailyEntry: { findUnique: vi.fn(), findMany: vi.fn() },
  playerDailyStats: { upsert: vi.fn() },
}));

vi.mock("@repo/database", () => ({
  database: db,
  determineRiskLevel: (): string => "LOW",
}));

const days = Array.from({ length: 31 }, (_, i) => new Date(2026, 2, i + 2));
const flatRows = days.map((date) => ({
  date,
  rpe: 1,
  recovery: 1,
  duration: 2,
  teamSession: {
    type: "MATCH",
    sharedMinutes: 3,
    attendance: [{ minutesPlayed: 1 }],
  },
}));

async function statsFor(rows: typeof flatRows) {
  const selectedDates: Date[][] = [];
  db.dailyEntry.findMany.mockImplementation(({ where }) => {
    const { gte, lte } = where.date;
    const selected = rows.filter((row) => row.date >= gte && row.date <= lte);
    selectedDates.push(selected.map((row) => row.date));
    return selected;
  });
  db.dailyEntry.findUnique.mockImplementation(({ where }) => {
    const { date } = where.playerId_date;
    return rows.find((row) => row.date.getTime() === date.getTime()) ?? null;
  });
  await GET(
    new Request("http://localhost/cron/stats", {
      headers: { authorization: "Bearer test-secret" },
    })
  );

  const stats = db.playerDailyStats.upsert.mock.calls[0]?.[0].create;
  return { selectedDates, stats };
}

describe("stats cron date windows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", "test-secret");
    vi.useFakeTimers({ now: new Date(2026, 2, 31, 12) });
    db.season.findMany.mockResolvedValue([{ id: "season", teamId: "team" }]);
    db.player.findMany.mockResolvedValue([{ id: "player" }]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("counts exactly 7 and 28 civil dates including today", async () => {
    const { selectedDates, stats } = await statsFor(flatRows);
    const week = days.slice(23, 30);
    expect.soft(selectedDates).toEqual([week, days.slice(2, 30), week, week]);
    expect(stats).toMatchObject({ srpe: 1, acuteLoad: 7, chronicLoad: 7 });
    expect(stats.acwr).toBe(1);
  });

  it("leaves a reported 0 out of the 7-day mean", async () => {
    const rows = [6, 0, 8].map((rpe, i) => ({ ...flatRows[23 + 3 * i], rpe }));
    const { stats } = await statsFor(rows);
    expect(stats).toMatchObject({ rpeAvg7d: 7, acuteLoad: 14 });
  });

  it("is null when every report in the window is 0", async () => {
    const rows = flatRows.slice(28, 30).map((row) => ({ ...row, rpe: 0 }));
    const { stats } = await statsFor(rows);
    expect(stats).toMatchObject({ rpeAvg7d: null, acwr: null });
  });
});
