import "server-only";

import { database } from "@repo/database";
import type { PhysicalTestKind } from "@repo/database/physical-tests";
import { civilDateToUtcMidnight } from "@repo/database/recoverable-streak";
import { resolveStorageUrl } from "@repo/storage/shared";

export type DatedTestValue = {
  readonly date: string;
  readonly value: number;
};

export type SquadTestRow = {
  readonly playerId: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly value: number | null;
  readonly previous: DatedTestValue | null;
};

export type PlayerTestResult = DatedTestValue & {
  readonly kind: PhysicalTestKind;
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
    orderBy: { name: "asc" },
  });
  const playerId = { in: players.map((player) => player.id) };
  const day = civilDateToUtcMidnight(date);

  const [current, latestDates] = await Promise.all([
    database.physicalTestResult.findMany({
      where: { playerId, kind, date: day },
      select: { playerId: true, value: true },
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
    select: { playerId: true, date: true, value: true },
  });

  const currentByPlayer = new Map(
    current.map((row) => [row.playerId, Number(row.value)])
  );
  const previousByPlayer = new Map(
    previous.map((row) => [
      row.playerId,
      { date: toCivilDate(row.date), value: Number(row.value) },
    ])
  );

  return players.map((player) => ({
    playerId: player.id,
    name: player.name,
    imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
    value: currentByPlayer.get(player.id) ?? null,
    previous: previousByPlayer.get(player.id) ?? null,
  }));
}

export async function loadPlayerTestResults(
  playerId: string
): Promise<PlayerTestResult[]> {
  const rows = await database.physicalTestResult.findMany({
    where: { playerId },
    orderBy: { date: "asc" },
    select: { kind: true, date: true, value: true },
  });
  return rows.map((row) => ({
    kind: row.kind,
    date: toCivilDate(row.date),
    value: Number(row.value),
  }));
}
