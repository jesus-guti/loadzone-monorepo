/** Blob and Prisma I/O for the demo club's photos and crest. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { del, put } from "@vercel/blob";
import * as storageShared from "../../../storage/shared";
import type { PrismaClient } from "../../generated/client";
import { DEMO_CLUB_SLUG } from "./constants";
import {
  DEMO_MEDIA_DIR,
  listMediaFiles,
  ownedBlobPathnames,
  planMediaUploads,
  type SeededPlayer,
  storedImageUrl,
} from "./media";
import { isDemoClub } from "./teardown-core";

// tsx loads packages/storage as CommonJS (its package.json has no "type"), so a
// named import of its ESM source fails at runtime; read it through the namespace.
const { thumbnailPathname } =
  (storageShared as { default?: typeof storageShared }).default ??
  storageShared;

/** Best effort: a thumbnail exists only once the app has served or built it. */
async function deleteThumbnails(
  pathnames: readonly string[],
  token: string
): Promise<void> {
  try {
    await del(pathnames.map(thumbnailPathname), { token });
  } catch {
    // Missing thumbnails are fine.
  }
}

/** Same store the apps read from: private, token from the environment. */
export function blobToken(env: NodeJS.ProcessEnv): string | null {
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  return token ? token : null;
}

export async function uploadDemoMedia(
  db: PrismaClient,
  input: {
    readonly token: string;
    readonly clubId: string;
    readonly teamId: string;
    readonly players: readonly SeededPlayer[];
  }
): Promise<{ crest: boolean; photos: number }> {
  const uploads = planMediaUploads({ ...input, files: listMediaFiles() });
  let crest = false;
  let photos = 0;
  for (const upload of uploads) {
    const result = await put(
      upload.pathname,
      readFileSync(path.join(DEMO_MEDIA_DIR, upload.file)),
      {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: upload.contentType,
        token: input.token,
      }
    );
    // Overwritten in place, so drop the old thumbnail; the app rebuilds it.
    await deleteThumbnails([result.pathname], input.token);
    const url = storedImageUrl(result.pathname);
    if (upload.target.kind === "crest") {
      await db.club.update({
        where: { id: input.clubId },
        data: { logoUrl: url },
      });
      await db.team.update({
        where: { id: input.teamId },
        data: { logoUrl: url },
      });
      crest = true;
    } else {
      await db.player.update({
        where: { id: upload.target.playerId },
        data: { imageUrl: url },
      });
      photos += 1;
    }
  }
  return { crest, photos };
}

/**
 * Deletes the demo club's own blobs. Run it before the database teardown,
 * while the rows still say which files are the club's.
 */
export async function removeDemoMedia(
  db: PrismaClient,
  input: { readonly token: string | null; readonly dryRun: boolean }
): Promise<string> {
  const club = await db.club.findUnique({
    where: { slug: DEMO_CLUB_SLUG },
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      teams: {
        select: {
          id: true,
          logoUrl: true,
          players: { select: { imageUrl: true } },
        },
      },
    },
  });
  if (!(club && isDemoClub(club))) {
    return "Media: no demo club, no files to remove.";
  }
  const pathnames = ownedBlobPathnames({
    clubId: club.id,
    teamIds: club.teams.map((team) => team.id),
    storedUrls: [
      club.logoUrl,
      ...club.teams.flatMap((team) => [
        team.logoUrl,
        ...team.players.map((player) => player.imageUrl),
      ]),
    ],
  });
  if (pathnames.length === 0) {
    return "Media: the demo club has no stored files.";
  }
  if (input.dryRun) {
    return `Media: would delete ${pathnames.length} file(s) from Blob.`;
  }
  if (!input.token) {
    return `Media: BLOB_READ_WRITE_TOKEN is not set, so ${pathnames.length} file(s) stay in Blob.`;
  }
  await del(pathnames, { token: input.token });
  await deleteThumbnails(pathnames, input.token);
  return `Media: deleted ${pathnames.length} file(s) from Blob.`;
}
