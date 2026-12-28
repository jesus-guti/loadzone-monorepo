import { parseCatapultCsv } from "@repo/football-data/catapult";
import {
  normalizeCatapultName,
  suggestCatapultPlayers,
  uniqueCatapultNames,
} from "./external-load-matching";
import type { Prisma } from "./generated/client";
import { resolveLoadMinutes } from "./session-minutes";

const provider = "catapult";

type CatapultImportInput = {
  readonly teamId: string;
  readonly teamSessionId: string;
  readonly text: string;
};

type CatapultImportConfirmation = {
  readonly csvName: string;
  readonly playerId: string;
};

type CatapultMinutesOverride = {
  readonly playerId: string;
  readonly minutesPlayed: number;
};

type ImportLookup = Pick<
  Prisma.TransactionClient,
  "player" | "playerAlias" | "teamSession"
>;

type ImportWriter = {
  $transaction<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T>;
};

function readImport(text: string) {
  const rows = parseCatapultCsv(text);
  const names = rows
    .filter(({ split }) => split === "all")
    .map(({ playerName }) => playerName);
  return { rows, names };
}

async function loadRoster(db: ImportLookup, teamId: string, names: string[]) {
  const roster = await db.player.findMany({
    where: { teamId, isArchived: false },
    select: { id: true, name: true },
  });
  const uniqueNames = uniqueCatapultNames(names);
  const aliases = await db.playerAlias.findMany({
    where: { teamId, provider, normalizedName: { in: [...uniqueNames] } },
    select: { normalizedName: true, playerId: true },
  });
  const activePlayerIds = new Set(roster.map(({ id }) => id));
  return {
    roster,
    activePlayerIds,
    uniqueNames,
    aliases: new Map(
      aliases
        .filter(({ playerId }) => activePlayerIds.has(playerId))
        .map(({ normalizedName, playerId }) => [normalizedName, playerId])
    ),
  };
}

export async function previewCatapultImport(
  db: ImportLookup,
  input: CatapultImportInput
) {
  const { teamId, teamSessionId, text } = input;
  await db.teamSession.findFirstOrThrow({
    where: { id: teamSessionId, teamId },
    select: { id: true },
  });
  const { names } = readImport(text);
  const { roster, aliases } = await loadRoster(db, teamId, names);
  return suggestCatapultPlayers(names, roster, aliases);
}

function confirmedPlayers(
  names: readonly string[],
  confirmations: readonly CatapultImportConfirmation[],
  {
    activePlayerIds,
    uniqueNames,
    aliases,
  }: Awaited<ReturnType<typeof loadRoster>>
) {
  const aliasUpdates = new Map<string, string>();
  for (const { csvName, playerId } of confirmations) {
    const normalizedName = normalizeCatapultName(csvName);
    if (
      !(
        names.includes(csvName) &&
        activePlayerIds.has(playerId) &&
        uniqueNames.has(normalizedName)
      ) ||
      aliasUpdates.has(normalizedName)
    ) {
      throw new Error("Invalid or duplicated Catapult player confirmation");
    }
    aliasUpdates.set(normalizedName, playerId);
  }

  const matches = new Map<string, string>();
  const matchedIds = new Set<string>();
  const excludedNames: string[] = [];
  for (const name of names) {
    const key = normalizeCatapultName(name);
    const playerId = aliasUpdates.get(key) ?? aliases.get(key);
    if (!playerId) {
      excludedNames.push(name);
      continue;
    }
    if (matchedIds.has(playerId)) {
      throw new Error("Multiple Catapult names refer to the same player");
    }
    matchedIds.add(playerId);
    matches.set(name, playerId);
  }
  if (!matches.size) {
    throw new Error("Confirm at least one Catapult player to import");
  }
  return { matches, matchedIds, aliasUpdates, excludedNames };
}

function isPositiveMinutes(value: number | null): value is number {
  return value !== null && Number.isSafeInteger(value) && value > 0;
}

async function loadPlayerMinutes(
  tx: Prisma.TransactionClient,
  teamSessionId: string,
  matchedIds: ReadonlySet<string>,
  minutesOverrides: readonly CatapultMinutesOverride[]
) {
  const session = await tx.teamSession.findUniqueOrThrow({
    where: { id: teamSessionId },
    select: {
      type: true,
      sharedMinutes: true,
      appliesToAllPlayers: true,
      playerLinks: { select: { playerId: true } },
      attendance: {
        select: { playerId: true, status: true, minutesPlayed: true },
      },
    },
  });
  const minutes = new Map<string, number>();
  for (const { playerId, minutesPlayed } of minutesOverrides) {
    if (
      !matchedIds.has(playerId) ||
      minutes.has(playerId) ||
      !isPositiveMinutes(minutesPlayed)
    ) {
      throw new Error("Invalid or duplicated Catapult minutes override");
    }
    minutes.set(playerId, minutesPlayed);
  }
  const linkedPlayers = new Set(
    session.playerLinks.map(({ playerId }) => playerId)
  );
  const attendanceByPlayer = new Map(
    session.attendance.map((row) => [row.playerId, row])
  );
  for (const playerId of matchedIds) {
    if (minutes.has(playerId)) {
      continue;
    }
    const attendance = attendanceByPlayer.get(playerId);
    const sharedMinutesApply =
      (session.appliesToAllPlayers || linkedPlayers.has(playerId)) &&
      (attendance === undefined ||
        attendance.status === "PRESENT" ||
        attendance.status === "PENDING");
    const minutesPlayed = resolveLoadMinutes({
      sessionType: session.type,
      minutesPlayed: attendance?.minutesPlayed ?? null,
      sharedMinutes: sharedMinutesApply ? session.sharedMinutes : null,
      checkInDuration: null,
    });
    if (!isPositiveMinutes(minutesPlayed)) {
      throw new Error(
        "Explicit minutes are required for every matched player without positive played minutes"
      );
    }
    minutes.set(playerId, minutesPlayed);
  }
  return minutes;
}

export async function replaceCatapultImport(
  db: ImportWriter,
  input: CatapultImportInput & {
    readonly confirmations: readonly CatapultImportConfirmation[];
    readonly minutesOverrides?: readonly CatapultMinutesOverride[];
  }
) {
  const {
    teamId,
    teamSessionId,
    text,
    confirmations,
    minutesOverrides = [],
  } = input;
  const { rows, names } = readImport(text);
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "TeamSession"
      WHERE "id" = ${teamSessionId} AND "teamId" = ${teamId}
      FOR NO KEY UPDATE
    `;
    if (!locked.length) {
      throw new Error("Team session not found");
    }

    const roster = await loadRoster(tx, teamId, names);
    const { matches, matchedIds, aliasUpdates, excludedNames } =
      confirmedPlayers(names, confirmations, roster);
    const minutes = await loadPlayerMinutes(
      tx,
      teamSessionId,
      matchedIds,
      minutesOverrides
    );

    const loads = rows.flatMap(
      ({ playerName, date, sessionTitle, tags, otherMetrics, ...metrics }) => {
        const playerId = matches.get(playerName);
        if (playerId === undefined) {
          return [];
        }
        const minutesPlayed = minutes.get(playerId);
        if (minutesPlayed === undefined) {
          throw new Error("Missing Catapult minutes snapshot");
        }
        return [
          {
            ...metrics,
            teamSessionId,
            playerId,
            provider,
            hsrZones: [4, 5],
            minutesPlayed,
            otherMetrics: { ...otherMetrics, sessionTitle, date, tags },
          },
        ];
      }
    );
    const orderedAliases = [...aliasUpdates].sort(([a], [b]) =>
      a.localeCompare(b)
    );
    for (const [normalizedName, playerId] of orderedAliases) {
      const key = { teamId, provider, normalizedName };
      await tx.playerAlias.upsert({
        where: { teamId_provider_normalizedName: key },
        create: { ...key, playerId },
        update: { playerId },
      });
    }
    await tx.externalLoad.deleteMany({ where: { teamSessionId, provider } });
    await tx.externalLoad.createMany({ data: loads });
    return { savedPlayerIds: [...matchedIds], excludedNames };
  });
}
