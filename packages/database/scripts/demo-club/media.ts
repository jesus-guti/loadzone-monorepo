/**
 * Demo club photos and crest. The rules (which files, which blob paths, which
 * blobs teardown may delete) are pure so they are testable without Blob or a
 * database. `media-store.ts` does the I/O.
 *
 * Paths follow the app's own upload keys, so the staff app (`/api/blob`) and
 * the player app (`/api/cromo-media`) read them like any uploaded image.
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Committed images: `crest.png` and `players/<shirt number>.jpg`. */
export const DEMO_MEDIA_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "media"
);

const PRIVATE_BLOB_ROUTE = "/api/blob?pathname=";
const CREST_FILE = "crest.png";
const PLAYERS_DIR = "players";
const LEADING_SLASHES = /^\/+/;

export type MediaUpload = {
  readonly file: string;
  readonly pathname: string;
  readonly contentType: string;
  /** What the row stores once uploaded. */
  readonly target:
    | { readonly kind: "crest" }
    | { readonly kind: "player"; readonly playerId: string };
};

export type SeededPlayer = {
  readonly id: string;
  readonly shirtNumber: number;
};

function contentTypeOf(file: string): string {
  const extension = path.extname(file).toLowerCase();
  if (extension === ".png") {
    return "image/png";
  }
  if (extension === ".webp") {
    return "image/webp";
  }
  return "image/jpeg";
}

/** Lists the committed files once. Absent folders mean "no images". */
export function listMediaFiles(dir: string = DEMO_MEDIA_DIR): Set<string> {
  const found = new Set<string>();
  const read = (relative: string) => {
    try {
      for (const name of readdirSync(path.join(dir, relative))) {
        found.add(relative ? `${relative}/${name}` : name);
      }
    } catch {
      // Missing folder: nothing to add.
    }
  };
  read("");
  read(PLAYERS_DIR);
  return found;
}

function playerFile(
  files: ReadonlySet<string>,
  shirtNumber: number
): string | null {
  for (const extension of [".jpg", ".jpeg", ".webp", ".png"]) {
    const candidate = `${PLAYERS_DIR}/${shirtNumber}${extension}`;
    if (files.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function planMediaUploads(input: {
  readonly clubId: string;
  readonly teamId: string;
  readonly players: readonly SeededPlayer[];
  readonly files: ReadonlySet<string>;
}): MediaUpload[] {
  const uploads: MediaUpload[] = [];
  if (input.files.has(CREST_FILE)) {
    uploads.push({
      file: CREST_FILE,
      pathname: `clubs/${input.clubId}/logo/demo-${CREST_FILE}`,
      contentType: contentTypeOf(CREST_FILE),
      target: { kind: "crest" },
    });
  }
  for (const player of input.players) {
    const file = playerFile(input.files, player.shirtNumber);
    if (file) {
      uploads.push({
        file,
        pathname: `teams/${input.teamId}/players/${player.id}/demo-photo${path.extname(file)}`,
        contentType: contentTypeOf(file),
        target: { kind: "player", playerId: player.id },
      });
    }
  }
  return uploads;
}

/** The value the app stores for a private blob (see `resolveStorageUrl`). */
export function storedImageUrl(pathname: string): string {
  return `${PRIVATE_BLOB_ROUTE}${encodeURIComponent(pathname)}`;
}

function blobPathname(stored: string): string | null {
  if (stored.startsWith(PRIVATE_BLOB_ROUTE)) {
    return decodeURIComponent(stored.slice(PRIVATE_BLOB_ROUTE.length));
  }
  if (stored.includes(".private.blob.vercel-storage.com/")) {
    try {
      return new URL(stored).pathname.replace(LEADING_SLASHES, "") || null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Blobs teardown may delete: only private paths under this club or its teams.
 * Anything else a row points at (another club's file, an external URL) stays.
 */
export function ownedBlobPathnames(input: {
  readonly clubId: string;
  readonly teamIds: readonly string[];
  readonly storedUrls: readonly (string | null)[];
}): string[] {
  const prefixes = [
    `clubs/${input.clubId}/`,
    ...input.teamIds.map((teamId) => `teams/${teamId}/`),
  ];
  const owned = new Set<string>();
  for (const stored of input.storedUrls) {
    const pathname = stored ? blobPathname(stored) : null;
    if (pathname && prefixes.some((prefix) => pathname.startsWith(prefix))) {
      owned.add(pathname);
    }
  }
  return [...owned];
}
