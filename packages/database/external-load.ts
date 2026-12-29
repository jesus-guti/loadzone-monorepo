import type { CatapultRow } from "@repo/football-data/catapult";
import {
  normalizeCatapultName,
  suggestCatapultPlayers,
  uniqueCatapultNames,
} from "./external-load-matching";
import type { AttendanceStatus, Prisma } from "./generated/client";
import {
  FULL_MATCH_LENGTH_DEFAULT,
  type SessionKind,
  SHARED_SESSION_MINUTES_DEFAULT,
} from "./session-minutes";

const provider = "catapult";

export type CatapultSplit = Pick<
  CatapultRow,
  "split" | "distanceM" | "hsrM" | "playerLoad" | "accelerationsOver3"
>;

type CatapultImportInput = {
  readonly teamId: string;
  readonly teamSessionId: string;
  readonly rows: readonly CatapultRow[];
};

type CatapultImportPlayer = {
  readonly csvName: string;
  readonly playerId: string;
  readonly minutesPlayed: number;
};

type PreviewReader = Pick<
  Prisma.TransactionClient,
  "externalLoad" | "player" | "playerAlias" | "teamSession"
>;

type ImportWriter = {
  $transaction<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T>;
};

type MinutesSource = {
  readonly type: SessionKind;
  readonly hasLineup: boolean;
  readonly sharedMinutes: number | null;
};

type PlayerOnSession = {
  readonly isOnSession: boolean;
  readonly attendance:
    | {
        readonly status: AttendanceStatus;
        readonly minutesPlayed: number | null;
      }
    | undefined;
};

function proposedMinutes(
  session: MinutesSource,
  { attendance, isOnSession }: PlayerOnSession
): number | null {
  if (attendance && attendance.minutesPlayed !== null) {
    return attendance.minutesPlayed || null;
  }
  if (attendance?.status === "ABSENT" || attendance?.status === "EXCUSED") {
    return null;
  }
  if (session.type === "MATCH") {
    return session.hasLineup ? null : FULL_MATCH_LENGTH_DEFAULT;
  }
  return isOnSession
    ? (session.sharedMinutes ?? SHARED_SESSION_MINUTES_DEFAULT)
    : null;
}

function assumedSessionMinutes({
  type,
  hasLineup,
  sharedMinutes,
}: MinutesSource): number | null {
  if (type === "MATCH") {
    return hasLineup ? null : FULL_MATCH_LENGTH_DEFAULT;
  }
  return sharedMinutes === null ? SHARED_SESSION_MINUTES_DEFAULT : null;
}

function importablePlayers({
  teamId,
  teamSessionId,
}: Omit<CatapultImportInput, "rows">): Prisma.PlayerWhereInput {
  return {
    teamId,
    OR: [
      { isArchived: false },
      { externalLoads: { some: { teamSessionId, provider } } },
    ],
  };
}

function csvPlayerNames(rows: readonly CatapultRow[]): string[] {
  return rows
    .filter(({ split }) => split === "all")
    .map(({ playerName }) => playerName);
}

function playerSplits(
  rows: readonly CatapultRow[],
  csvName: string
): CatapultSplit[] {
  return rows
    .filter(({ playerName }) => playerName === csvName)
    .map(({ split, distanceM, hsrM, playerLoad, accelerationsOver3 }) => ({
      split,
      distanceM,
      hsrM,
      playerLoad,
      accelerationsOver3,
    }));
}

export async function previewCatapultImport(
  db: PreviewReader,
  { teamId, teamSessionId, rows }: CatapultImportInput
) {
  const session = await db.teamSession.findFirst({
    where: { id: teamSessionId, teamId, status: { not: "CANCELLED" } },
    select: {
      title: true,
      startsAt: true,
      type: true,
      sharedMinutes: true,
      appliesToAllPlayers: true,
      playerLinks: { select: { playerId: true } },
      attendance: {
        select: { playerId: true, status: true, minutesPlayed: true },
      },
      lineup: { select: { id: true } },
    },
  });
  if (!session) {
    return null;
  }

  const names = csvPlayerNames(rows);
  const [roster, aliases, replacedPlayers] = await Promise.all([
    db.player.findMany({
      where: importablePlayers({ teamId, teamSessionId }),
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.playerAlias.findMany({
      where: {
        teamId,
        provider,
        normalizedName: { in: [...uniqueCatapultNames(names)] },
      },
      select: { normalizedName: true, playerId: true },
    }),
    db.externalLoad.count({
      where: { teamSessionId, provider, split: "all" },
    }),
  ]);

  const source: MinutesSource = {
    type: session.type,
    hasLineup: Boolean(session.lineup),
    sharedMinutes: session.sharedMinutes,
  };
  const linkedIds = new Set(session.playerLinks.map((link) => link.playerId));
  const attendance = new Map(
    session.attendance.map((row) => [row.playerId, row])
  );
  const suggestions = suggestCatapultPlayers(
    names,
    roster,
    new Map(
      aliases.map(({ normalizedName, playerId }) => [normalizedName, playerId])
    )
  );

  return {
    session: {
      title: session.title,
      startsAt: session.startsAt,
      type: session.type,
    },
    replacedPlayers,
    assumedMinutes: assumedSessionMinutes(source),
    roster: roster.map(({ id, name }) => ({
      id,
      name,
      minutesPlayed: proposedMinutes(source, {
        attendance: attendance.get(id),
        isOnSession: session.appliesToAllPlayers || linkedIds.has(id),
      }),
    })),
    players: suggestions.map((suggestion) => ({
      ...suggestion,
      splits: playerSplits(rows, suggestion.csvName),
    })),
  };
}

function includedByCsvName(
  csvNames: ReadonlySet<string>,
  rosterIds: ReadonlySet<string>,
  players: readonly CatapultImportPlayer[]
) {
  if (!players.length) {
    throw new Error("Confirm at least one Catapult player to import");
  }
  const byCsvName = new Map<string, CatapultImportPlayer>();
  const playerIds = new Set<string>();
  for (const player of players) {
    const { csvName, playerId, minutesPlayed } = player;
    if (!csvNames.has(csvName) || byCsvName.has(csvName)) {
      throw new Error("Unknown or repeated Catapult name");
    }
    if (!rosterIds.has(playerId)) {
      throw new Error("Catapult player is not in the roster");
    }
    if (playerIds.has(playerId)) {
      throw new Error("Multiple Catapult names refer to the same player");
    }
    if (!(Number.isSafeInteger(minutesPlayed) && minutesPlayed > 0)) {
      throw new Error("Catapult minutes must be a positive whole number");
    }
    byCsvName.set(csvName, player);
    playerIds.add(playerId);
  }
  return byCsvName;
}

export async function replaceCatapultImport(
  db: ImportWriter,
  {
    teamId,
    teamSessionId,
    rows,
    players,
  }: CatapultImportInput & {
    readonly players: readonly CatapultImportPlayer[];
  }
): Promise<void> {
  const names = csvPlayerNames(rows);
  await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "TeamSession"
      WHERE "id" = ${teamSessionId} AND "teamId" = ${teamId}
        AND "status" <> 'CANCELLED'
      FOR NO KEY UPDATE
    `;
    if (!locked.length) {
      throw new Error("Team session not found");
    }

    const roster = await tx.player.findMany({
      where: importablePlayers({ teamId, teamSessionId }),
      select: { id: true },
    });
    const included = includedByCsvName(
      new Set(names),
      new Set(roster.map(({ id }) => id)),
      players
    );

    const loads = rows.flatMap(
      ({ playerName, date, sessionTitle, tags, otherMetrics, ...metrics }) => {
        const player = included.get(playerName);
        if (!player) {
          return [];
        }
        return [
          {
            ...metrics,
            teamSessionId,
            playerId: player.playerId,
            provider,
            hsrZones: [4, 5],
            minutesPlayed: player.minutesPlayed,
            otherMetrics: { ...otherMetrics, sessionTitle, date, tags },
          },
        ];
      }
    );

    const unambiguousNames = uniqueCatapultNames(names);
    const aliases = players
      .map(({ csvName, playerId }) => ({
        normalizedName: normalizeCatapultName(csvName),
        playerId,
      }))
      .filter(({ normalizedName }) => unambiguousNames.has(normalizedName))
      .sort((a, b) => a.normalizedName.localeCompare(b.normalizedName));
    for (const { normalizedName, playerId } of aliases) {
      const key = { teamId, provider, normalizedName };
      await tx.playerAlias.upsert({
        where: { teamId_provider_normalizedName: key },
        create: { ...key, playerId },
        update: { playerId },
      });
    }
    await tx.externalLoad.deleteMany({ where: { teamSessionId, provider } });
    await tx.externalLoad.createMany({ data: loads });
  });
}
