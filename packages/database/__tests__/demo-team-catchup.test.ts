import { expect, it, vi } from "vitest";
import { catchUpDemoTeam } from "../demo-team-catchup";
import type { PrismaClient } from "../generated/client";

it("keeps the demo catch-up reads fixed across roster sizes and skips existing entries", async () => {
  const endDate = new Date("2026-07-06");
  const startsAt = new Date("2026-07-07T17:00:00Z");
  const now = new Date("2026-07-07T22:30:00Z");
  const counts: number[] = [];

  for (const size of [1, 20]) {
    const players = Array.from({ length: size }, (_, i) => ({
      id: `player-${i}`,
    }));
    const db = {
      team: {
        findFirst: vi.fn().mockResolvedValue({
          id: "team",
          clubId: "club",
          seasons: [{ id: "season", endDate }],
        }),
      },
      player: { findMany: vi.fn().mockResolvedValue(players) },
      teamSession: {
        findMany: vi.fn().mockResolvedValue([
          { id: "july-6", startsAt: new Date("2026-07-06T17:00:00Z") },
          { id: "july-7", startsAt },
          { id: "july-8", startsAt: new Date("2026-07-08T17:00:00Z") },
        ]),
        create: vi.fn(),
      },
      dailyEntry: {
        findMany: vi.fn().mockResolvedValue(
          players.flatMap(({ id: playerId }) =>
            ["2026-07-06", "2026-07-07", "2026-07-08"].map((day) => ({
              playerId,
              date: new Date(day),
            }))
          )
        ),
        createMany: vi.fn(),
      },
      sessionAttendance: { createMany: vi.fn() },
      season: { update: vi.fn() },
    };

    expect(
      await catchUpDemoTeam(db as unknown as PrismaClient, {
        clubId: "club",
        now,
      })
    ).toEqual({ createdSessions: 0, createdEntries: 0 });
    expect(db.teamSession.create).not.toHaveBeenCalled();
    expect(db.dailyEntry.createMany).not.toHaveBeenCalled();
    expect(db.sessionAttendance.createMany).not.toHaveBeenCalled();
    expect(db.season.update.mock.calls).toEqual([
      [{ where: { id: "season" }, data: { endDate: new Date("2026-07-08") } }],
    ]);
    counts.push(
      db.team.findFirst.mock.calls.length +
        db.player.findMany.mock.calls.length +
        db.teamSession.findMany.mock.calls.length +
        db.dailyEntry.findMany.mock.calls.length
    );
  }
  expect(counts).toEqual([4, 4]);
});
