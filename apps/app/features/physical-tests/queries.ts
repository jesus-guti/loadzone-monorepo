import "server-only";

import { database } from "@repo/database";
import {
  meanAttempt,
  PHYSICAL_TEST_KINDS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { civilDateToUtcMidnight } from "@repo/database/recoverable-streak";
import { toWallClock } from "@repo/database/team-time";
import { resolveStorageUrl } from "@repo/storage/shared";
import type { DashboardPlayer } from "@/features/dashboard/dashboard-state";
import {
  attachSessions,
  type DatedTestValue,
  type TestResult,
} from "./test-history";

export type SquadTestRow = {
  readonly playerId: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly attempts: readonly number[];
  readonly previous: DatedTestValue | null;
};

export type SessionTestSheet = {
  readonly kind: PhysicalTestKind;
  readonly rows: readonly SquadTestRow[];
};

function toCivilDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function loadSquad(teamId: string): Promise<DashboardPlayer[]> {
  const players = await database.player.findMany({
    where: { teamId, isArchived: false },
    select: { id: true, name: true, imageUrl: true },
  });
  // Sorted here: the database may put accented names such as Álvaro after Z.
  return players
    .sort((left, right) => left.name.localeCompare(right.name, "es"))
    .map((player) => ({
      id: player.id,
      name: player.name,
      imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
    }));
}

export async function loadSessionTestSheets({
  players,
  kinds,
  date,
}: {
  players: readonly DashboardPlayer[];
  kinds: readonly PhysicalTestKind[];
  date: string;
}): Promise<SessionTestSheet[]> {
  if (kinds.length === 0) {
    return [];
  }
  const playerId = { in: players.map((player) => player.id) };
  const kind = { in: [...kinds] };
  const day = civilDateToUtcMidnight(date);

  const [current, latestDates] = await Promise.all([
    database.physicalTestResult.findMany({
      where: { playerId, kind, date: day },
      select: { playerId: true, kind: true, attempts: true },
    }),
    database.physicalTestResult.groupBy({
      by: ["playerId", "kind"],
      where: { playerId, kind, date: { lt: day } },
      _max: { date: true },
    }),
  ]);
  const previous = await database.physicalTestResult.findMany({
    where: {
      OR: latestDates.flatMap((row) =>
        row._max.date
          ? [{ playerId: row.playerId, kind: row.kind, date: row._max.date }]
          : []
      ),
    },
    select: { playerId: true, kind: true, date: true, attempts: true },
  });

  const currentAttempts = new Map(
    current.map((row) => [
      `${row.playerId}:${row.kind}`,
      row.attempts.map(Number),
    ])
  );
  const previousValues = new Map(
    previous.flatMap((row) => {
      const value = meanAttempt(row.kind, row.attempts.map(Number));
      return value === null
        ? []
        : [
            [
              `${row.playerId}:${row.kind}`,
              { date: toCivilDate(row.date), value },
            ] as const,
          ];
    })
  );

  return PHYSICAL_TEST_KINDS.filter((option) => kinds.includes(option)).map(
    (option) => ({
      kind: option,
      rows: players.map((player) => ({
        playerId: player.id,
        name: player.name,
        imageUrl: player.imageUrl,
        attempts: currentAttempts.get(`${player.id}:${option}`) ?? [],
        previous: previousValues.get(`${player.id}:${option}`) ?? null,
      })),
    })
  );
}

export async function loadTestResults({
  teamId,
  timeZone,
  playerIds,
}: {
  teamId: string;
  timeZone: string;
  playerIds: readonly string[];
}): Promise<TestResult[]> {
  const [rows, sessions] = await Promise.all([
    database.physicalTestResult.findMany({
      where: { playerId: { in: [...playerIds] } },
      orderBy: [{ date: "asc" }, { kind: "asc" }],
      select: { playerId: true, kind: true, date: true, attempts: true },
    }),
    database.teamSession.findMany({
      where: {
        teamId,
        status: { not: "CANCELLED" },
        physicalTests: { some: {} },
      },
      orderBy: { startsAt: "asc" },
      select: {
        id: true,
        title: true,
        startsAt: true,
        physicalTests: { select: { kind: true } },
      },
    }),
  ]);

  return attachSessions(
    rows.flatMap((row) => {
      const attempts = row.attempts.map(Number);
      const value = meanAttempt(row.kind, attempts);
      return value === null
        ? []
        : [
            {
              playerId: row.playerId,
              kind: row.kind,
              date: toCivilDate(row.date),
              value,
              attempts,
            },
          ];
    }),
    sessions.map((session) => ({
      session: {
        id: session.id,
        title: session.title,
        startsAt: toWallClock(session.startsAt, timeZone),
      },
      kinds: session.physicalTests.map((test) => test.kind),
    }))
  );
}
