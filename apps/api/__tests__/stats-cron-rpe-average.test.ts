import { beforeEach, describe, expect, it, vi } from "vitest";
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

async function rpeAvg7dFor(rpeValues: readonly number[]): Promise<unknown> {
  db.dailyEntry.findMany.mockResolvedValue(
    rpeValues.map((rpe) => ({
      rpe,
      recovery: null,
      duration: null,
      teamSession: null,
    }))
  );

  await GET(
    new Request("http://localhost/cron/stats", {
      headers: { authorization: "Bearer test-secret" },
    })
  );

  return db.playerDailyStats.upsert.mock.calls[0]?.[0].create.rpeAvg7d;
}

describe("stats cron rpeAvg7d", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", "test-secret");
    db.season.findMany.mockResolvedValue([{ id: "season", teamId: "team" }]);
    db.player.findMany.mockResolvedValue([{ id: "player" }]);
    db.dailyEntry.findUnique.mockResolvedValue(null);
  });

  it("leaves a reported 0 out of the 7-day mean", async () => {
    expect(await rpeAvg7dFor([6, 0, 8])).toBe(7);
  });

  it("is null when every report in the window is 0", async () => {
    expect(await rpeAvg7dFor([0, 0])).toBeNull();
  });
});
