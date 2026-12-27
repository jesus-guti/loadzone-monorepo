import { afterEach, expect, it, vi } from "vitest";
import { reopenInjury } from "@/features/injuries/actions/injury-actions";
import {
  markExcusedAbsence,
  unmarkExcusedAbsence,
} from "@/features/players/actions/excuse-absence";

const db = vi.hoisted(() => ({
  selectedSeason: "current",
  $queryRaw: vi.fn(),
  $transaction: (
    operation: (tx: object) => Promise<unknown>
  ): Promise<unknown> => operation(db),
  player: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  season: { findFirst: vi.fn() },
  injury: {
    findFirst: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
    findMany: vi.fn(),
  },
  excusedAbsence: { deleteMany: vi.fn(), upsert: vi.fn(), findMany: vi.fn() },
  teamSession: { findMany: vi.fn() },
  dailyEntry: { findMany: vi.fn() },
}));

vi.mock("@repo/database", () => ({ database: db }));
vi.mock("@repo/database/client", () => ({ database: db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: () => ({
    activeTeam: { id: "team", timezone: "Europe/Madrid" },
    activeSeason: { id: db.selectedSeason },
    membershipId: "staff",
  }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

function setup(streakBaseline: number, currentStreak: number) {
  db.selectedSeason = "current";
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-19T22:30Z"));
  const player = {
    id: "player",
    teamId: "team",
    team: { timezone: "Europe/Madrid" },
    streakSeasonId: "current",
    streakBaseline,
    currentStreak,
    longestStreak: currentStreak,
  };
  db.player.findUnique.mockResolvedValue(player);
  db.player.findFirst.mockResolvedValue(player);
  const seasons = [
    {
      id: "current",
      startDate: new Date("2026-09-01"),
      endDate: new Date("2027-06-30"),
    },
    {
      id: "future",
      startDate: new Date("2027-09-01"),
      endDate: new Date("2028-06-30"),
    },
  ];
  db.season.findFirst.mockImplementation(({ where }) =>
    seasons.find((season) =>
      where.id
        ? season.id === where.id
        : season.startDate <= where.startDate.lte &&
          season.endDate >= where.endDate.gte
    )
  );
  db.injury.findMany.mockResolvedValue([]);
  db.excusedAbsence.findMany.mockResolvedValue([]);
  db.teamSession.findMany.mockResolvedValue([]);
  db.dailyEntry.findMany.mockResolvedValue([]);
  const form = new FormData();
  form.set("playerId", player.id);
  return form;
}

it("preserves the pre-rules baseline when staff reopen an injury with next season selected", async () => {
  const form = setup(20, 20);
  db.selectedSeason = "future";
  form.set("injuryId", "injury");
  db.injury.findFirst.mockResolvedValue({ id: "injury", playerId: "player" });
  db.injury.count.mockResolvedValue(1);
  expect(await reopenInjury({ success: false }, form)).toMatchObject({
    success: true,
  });
  expect(db.player.update.mock.lastCall?.[0].data).toMatchObject({
    streakSeasonId: "current",
    streakBaseline: 20,
    currentStreak: 20,
  });
});

it("keeps the six completed days after an excused absence", async () => {
  const form = setup(2, 8);
  form.set("date", "2026-10-06");
  const dates = [7, 8, 9, 12, 13, 14].map(
    (day) => new Date(Date.UTC(2026, 9, day))
  );
  db.teamSession.findMany.mockResolvedValue(
    dates.map((startsAt) => ({
      startsAt,
      appliesToAllPlayers: true,
      formAssignments: [],
    }))
  );
  db.dailyEntry.findMany.mockResolvedValue(
    dates.map((date) => ({
      date,
      preFilledAt: date,
      postFilledAt: date,
    }))
  );
  expect(await markExcusedAbsence({ success: false }, form)).toEqual({
    success: true,
  });
  expect(db.player.update.mock.lastCall?.[0].data.currentStreak).toBe(8);
});

it("records an absence in the season covering its date", async () => {
  const form = setup(0, 0);
  form.set("date", "2027-10-01");
  expect(await markExcusedAbsence({ success: false }, form)).toEqual({
    success: true,
  });
  expect(db.excusedAbsence.upsert.mock.lastCall?.[0]).toMatchObject({
    create: { seasonId: "future" },
    update: { seasonId: "future" },
  });
});

it("uses the team's first day of a new season when removing an old excuse", async () => {
  const form = setup(20, 20);
  vi.setSystemTime(new Date("2027-08-31T22:30Z"));
  form.set("date", "2026-10-06");
  expect(await unmarkExcusedAbsence({ success: false }, form)).toEqual({
    success: true,
  });
  expect(db.player.update.mock.lastCall?.[0].data).toMatchObject({
    streakSeasonId: "future",
    streakBaseline: 0,
    currentStreak: 0,
  });
});

it("rejects a date between seasons even with a season selected", async () => {
  const form = setup(2, 8);
  form.set("date", "2027-07-01");
  expect(await markExcusedAbsence({ success: false }, form)).toEqual({
    success: false,
    error: "Temporada no encontrada.",
  });
  expect(db.excusedAbsence.upsert).not.toHaveBeenCalled();
});
