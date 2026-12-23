import "server-only";

import { database } from "@repo/database";
import {
  meanAttempt,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { civilDateToUtcMidnight } from "@repo/database/recoverable-streak";
import { resolveStorageUrl } from "@repo/storage/shared";
import { toWallClock } from "@/features/sessions/selected-day";

export type DatedTestValue = {
  readonly date: string;
  readonly value: number;
};

export type SquadTestRow = {
  readonly playerId: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly attempts: readonly number[];
  readonly previous: DatedTestValue | null;
};

export type PlayerTestResult = DatedTestValue & {
  readonly kind: PhysicalTestKind;
  readonly attempts: readonly number[];
};

export type UpcomingSession = {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly time: string;
  readonly tests: readonly PhysicalTestKind[];
};

function toCivilDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function loadSquadTestRows({
  teamId,
  kind,
  date,
}: {
  teamId: string;
  kind: PhysicalTestKind;
  date: string;
}): Promise<SquadTestRow[]> {
  const players = await database.player.findMany({
    where: { teamId, isArchived: false },
    select: { id: true, name: true, imageUrl: true },
  });
  // Sorted here: the database may put accented names such as Álvaro after Z.
  players.sort((left, right) => left.name.localeCompare(right.name, "es"));
  const playerId = { in: players.map((player) => player.id) };
  const day = civilDateToUtcMidnight(date);

  const [current, latestDates] = await Promise.all([
    database.physicalTestResult.findMany({
      where: { playerId, kind, date: day },
      select: { playerId: true, attempts: true },
    }),
    database.physicalTestResult.groupBy({
      by: ["playerId"],
      where: { playerId, kind, date: { lt: day } },
      _max: { date: true },
    }),
  ]);
  // One row per Player, so the history never leaves the database.
  const previous = await database.physicalTestResult.findMany({
    where: {
      kind,
      OR: latestDates.flatMap((row) =>
        row._max.date ? [{ playerId: row.playerId, date: row._max.date }] : []
      ),
    },
    select: { playerId: true, date: true, attempts: true },
  });

  const currentByPlayer = new Map(
    current.map((row) => [row.playerId, row.attempts.map(Number)])
  );
  const previousByPlayer = new Map(
    previous.flatMap((row) => {
      const value = meanAttempt(kind, row.attempts.map(Number));
      return value === null
        ? []
        : [[row.playerId, { date: toCivilDate(row.date), value }] as const];
    })
  );

  return players.map((player) => ({
    playerId: player.id,
    name: player.name,
    imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
    attempts: currentByPlayer.get(player.id) ?? [],
    previous: previousByPlayer.get(player.id) ?? null,
  }));
}

export async function loadPlayerTestResults(
  playerId: string
): Promise<PlayerTestResult[]> {
  const rows = await database.physicalTestResult.findMany({
    where: { playerId },
    orderBy: { date: "asc" },
    select: { kind: true, date: true, attempts: true },
  });
  return rows.flatMap((row) => {
    const attempts = row.attempts.map(Number);
    const value = meanAttempt(row.kind, attempts);
    return value === null
      ? []
      : [{ kind: row.kind, date: toCivilDate(row.date), value, attempts }];
  });
}

const UPCOMING_SESSIONS = 20;

/** Sessions a test can still be planned in, soonest first. Matches excluded. */
export async function loadUpcomingSessions(
  teamId: string
): Promise<UpcomingSession[]> {
  const sessions = await database.teamSession.findMany({
    where: {
      teamId,
      status: "SCHEDULED",
      type: { not: "MATCH" },
      endsAt: { gte: new Date() },
    },
    orderBy: { startsAt: "asc" },
    take: UPCOMING_SESSIONS,
    select: {
      id: true,
      title: true,
      startsAt: true,
      physicalTests: { select: { kind: true } },
    },
  });
  return sessions.map((session) => {
    const [date, time] = toWallClock(session.startsAt).split("T");
    return {
      id: session.id,
      title: session.title,
      date,
      time,
      tests: session.physicalTests.map((test) => test.kind),
    };
  });
}
