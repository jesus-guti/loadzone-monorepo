/**
 * One-shot backfill: prove private Club/Player blobs are readable for Streak Cromo
 * (`/api/cromo-media`) and regenerate public PWA icons from logos already in Blob.
 *
 * Usage: `pnpm --filter @repo/database backfill-org-media`
 * Loads `packages/database/.env*` then `apps/app/.env.local` (PWA + Blob tokens).
 */

import { dirname, join } from "node:path";
import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { publishOrgPwaIcons } from "@repo/storage/pwa-icon-publish";
import { toBlobDeleteTarget } from "@repo/storage/shared";
import { get } from "@vercel/blob";
import { config as loadEnv } from "dotenv";
import ws from "ws";
import { PrismaClient } from "../generated/client";
import { keys } from "../keys";

const databaseRoot = dirname(__dirname);
const repoRoot = join(databaseRoot, "../..");

loadEnv({ path: join(databaseRoot, ".env") });
loadEnv({ path: join(databaseRoot, ".env.local"), override: true });
loadEnv({ path: join(repoRoot, "apps/app/.env.local"), override: true });

neonConfig.webSocketConstructor = ws;
const database = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: keys().DATABASE_URL }),
});

type ProbeResult = {
  readonly id: string;
  readonly label: string;
  readonly ok: boolean;
  readonly error?: string;
};

async function readStream(
  stream: ReadableStream<Uint8Array> | NodeJS.ReadableStream
): Promise<Buffer> {
  if ("getReader" in stream) {
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value) {
        chunks.push(value);
      }
    }
    return Buffer.concat(chunks);
  }

  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function loadPrivateBytes(stored: string): Promise<Buffer> {
  const pathname = toBlobDeleteTarget(stored);
  const result = await get(pathname, { access: "private" });
  if (result?.statusCode !== 200 || !result.stream) {
    const status = result?.statusCode ?? "missing";
    throw new Error(`blob ${status} for ${pathname}`);
  }
  return readStream(result.stream);
}

async function probeStored(
  id: string,
  label: string,
  stored: string | null
): Promise<ProbeResult> {
  if (!stored) {
    return { id, label, ok: false, error: "missing" };
  }
  try {
    await loadPrivateBytes(stored);
    return { id, label, ok: true };
  } catch (error) {
    return {
      id,
      label,
      ok: false,
      error: error instanceof Error ? error.message : "unknown",
    };
  }
}

async function main(): Promise<void> {
  const [clubs, teams, players] = await Promise.all([
    database.club.findMany({
      select: { id: true, name: true, logoUrl: true },
    }),
    database.team.findMany({
      select: { id: true, name: true, logoUrl: true, clubId: true },
    }),
    database.player.findMany({
      where: { isArchived: false },
      select: { id: true, name: true, imageUrl: true, teamId: true },
    }),
  ]);

  const clubProbes: ProbeResult[] = [];
  const published: string[] = [];
  const publishErrors: string[] = [];

  for (const club of clubs) {
    if (!club.logoUrl) {
      clubProbes.push({
        id: club.id,
        label: club.name,
        ok: false,
        error: "missing",
      });
      continue;
    }
    const probe = await probeStored(club.id, club.name, club.logoUrl);
    clubProbes.push(probe);
    if (!probe.ok) {
      continue;
    }
    try {
      const bytes = await loadPrivateBytes(club.logoUrl);
      await publishOrgPwaIcons(
        { kind: "club", entityId: club.id, logoUrl: club.logoUrl },
        bytes
      );
      published.push(`club:${club.name}`);
    } catch (error) {
      publishErrors.push(
        `club ${club.name}: ${error instanceof Error ? error.message : "unknown"}`
      );
    }
  }

  for (const team of teams) {
    if (!team.logoUrl) {
      continue;
    }
    try {
      const bytes = await loadPrivateBytes(team.logoUrl);
      await publishOrgPwaIcons(
        { kind: "team", entityId: team.id, logoUrl: team.logoUrl },
        bytes
      );
      published.push(`team:${team.name}`);
    } catch (error) {
      publishErrors.push(
        `team ${team.name}: ${error instanceof Error ? error.message : "unknown"}`
      );
    }
  }

  const playerProbes: ProbeResult[] = [];
  for (const player of players) {
    if (!player.imageUrl) {
      continue;
    }
    playerProbes.push(
      await probeStored(player.id, player.name, player.imageUrl)
    );
  }

  const playersWithPhoto = players.filter((player) => player.imageUrl).length;
  const photoOk = playerProbes.filter((probe) => probe.ok).length;
  const crestOk = clubProbes.filter((probe) => probe.ok).length;

  console.log(
    JSON.stringify(
      {
        clubs: clubs.length,
        clubsWithReadableCrest: crestOk,
        clubsMissingLogo: clubProbes
          .filter((probe) => probe.error === "missing")
          .map((probe) => probe.label),
        clubsUnreadable: clubProbes
          .filter((probe) => !probe.ok && probe.error !== "missing")
          .map((probe) => ({ name: probe.label, error: probe.error })),
        players: players.length,
        playersWithPhoto,
        playerPhotosReadable: photoOk,
        playerPhotosUnreadable: playerProbes
          .filter((probe) => !probe.ok)
          .map((probe) => ({ name: probe.label, error: probe.error })),
        pwaIconsPublished: published,
        pwaPublishErrors: publishErrors,
      },
      null,
      2
    )
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await database.$disconnect();
  });
