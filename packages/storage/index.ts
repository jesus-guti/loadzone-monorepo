import "server-only";

import { del, get, put } from "@vercel/blob";
import { validateImageFile } from "./image-validation";
import { keys } from "./keys";
import {
  type ImageVariant,
  isPrivateImagePathname,
  isThumbnailPathname,
  resolveStorageUrl,
  thumbnailPathname,
  toBlobDeleteTarget,
} from "./shared";

export const DEFAULT_CACHE_MAX_AGE = 60 * 60 * 24 * 30;

/** Store access mode — must match the Vercel Blob store (private, immutable after create). */
const BLOB_STORE_ACCESS = "private" as const;

type ImageTarget = "club" | "player" | "user";

type BuildObjectKeyInput = {
  readonly target: ImageTarget;
  readonly entityId: string;
  readonly clubId?: string;
  readonly teamId?: string;
  readonly fileName: string;
};

type UploadImageInput = {
  readonly file: File;
  readonly objectKey: string;
  readonly previousUrl?: string | null;
  readonly cacheControlMaxAge?: number;
};

type UploadImageResult = {
  readonly pathname: string;
  readonly url: string;
};

export type PrivateImageResult =
  | {
      readonly status: 304;
      readonly etag: string;
      /** True when a thumbnail was requested but the original had to be sent. */
      readonly degraded: boolean;
    }
  | {
      readonly status: 200;
      readonly body: ReadableStream<Uint8Array> | Uint8Array<ArrayBuffer>;
      readonly contentType: string;
      readonly etag: string;
      readonly degraded: boolean;
    };

function ensureBlobToken(): void {
  if (!keys().BLOB_READ_WRITE_TOKEN) {
    throw new Error("Vercel Blob no está configurado.");
  }
}

function sanitizeFileName(fileName: string): string {
  const trimmedFileName = fileName.trim().toLowerCase();
  const [baseName = "image", extension = "webp"] = trimmedFileName.split(".");
  const sanitizedBaseName = baseName
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const sanitizedExtension = extension.replace(/[^a-z0-9]+/g, "").slice(0, 10);

  return `${sanitizedBaseName || "image"}.${sanitizedExtension || "webp"}`;
}

export function buildObjectKey({
  target,
  entityId,
  clubId,
  teamId,
  fileName,
}: BuildObjectKeyInput): string {
  const safeFileName = sanitizeFileName(fileName);
  const timestamp = Date.now();

  switch (target) {
    case "club":
      return `clubs/${entityId}/logo/${timestamp}-${safeFileName}`;
    case "user":
      return clubId
        ? `clubs/${clubId}/users/${entityId}/profile/${timestamp}-${safeFileName}`
        : `users/${entityId}/profile/${timestamp}-${safeFileName}`;
    case "player":
      if (!teamId) {
        throw new Error("El equipo es obligatorio para la foto de jugador.");
      }

      return `teams/${teamId}/players/${entityId}/${timestamp}-${safeFileName}`;
    default:
      throw new Error("Destino de imagen no soportado.");
  }
}

/**
 * Writes the thumbnail next to its original. Idempotent: the pathname is
 * derived from the original, so concurrent writers store the same bytes.
 */
async function storeThumbnail(
  originalPathname: string,
  original: Uint8Array
): Promise<{ bytes: Uint8Array<ArrayBuffer>; etag: string }> {
  // Loaded on demand so routes that only read originals never load the native addon.
  const { renderThumbnail } = await import("./image-thumbnail");
  const thumbnail = await renderThumbnail(original);
  const stored = await put(thumbnailPathname(originalPathname), thumbnail, {
    access: BLOB_STORE_ACCESS,
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: DEFAULT_CACHE_MAX_AGE,
    contentType: "image/webp",
  });

  return { bytes: new Uint8Array(thumbnail), etag: stored.etag };
}

/** Best effort: a missing thumbnail is rebuilt on first read. */
async function deleteImageBlobs(target: string): Promise<void> {
  await del(target);

  if (isPrivateImagePathname(target) && !isThumbnailPathname(target)) {
    try {
      await del(thumbnailPathname(target));
    } catch (error) {
      console.warn("Original deleted, but thumbnail cleanup failed.", error);
    }
  }
}

export async function uploadImage({
  file,
  objectKey,
  previousUrl,
  cacheControlMaxAge = DEFAULT_CACHE_MAX_AGE,
}: UploadImageInput): Promise<UploadImageResult> {
  ensureBlobToken();
  await validateImageFile(file);

  const result = await put(objectKey, file, {
    access: BLOB_STORE_ACCESS,
    addRandomSuffix: false,
    cacheControlMaxAge,
    contentType: file.type,
  });

  try {
    await storeThumbnail(
      result.pathname,
      new Uint8Array(await file.arrayBuffer())
    );
  } catch (error) {
    console.warn("Thumbnail generation deferred until the first read.", error);
  }

  const displayUrl = resolveStorageUrl(result.pathname) ?? result.pathname;

  if (previousUrl) {
    const previousTarget = toBlobDeleteTarget(previousUrl);
    if (previousTarget !== result.pathname && previousTarget !== result.url) {
      try {
        await deleteImageBlobs(previousTarget);
      } catch (error) {
        console.error(
          "New image stored, but previous image cleanup failed.",
          error
        );
      }
    }
  }

  return {
    pathname: result.pathname,
    url: displayUrl,
  };
}

export async function deleteObject(
  url: string | null | undefined
): Promise<void> {
  ensureBlobToken();

  if (!url) {
    return;
  }

  await deleteImageBlobs(toBlobDeleteTarget(url));
}

async function readOriginal(
  pathname: string,
  ifNoneMatch: string | undefined
): Promise<PrivateImageResult | null> {
  const result = await get(pathname, {
    access: BLOB_STORE_ACCESS,
    ifNoneMatch,
  });

  if (!result) {
    return null;
  }

  if (result.statusCode === 304) {
    return { status: 304, etag: result.blob.etag, degraded: false };
  }

  return {
    status: 200,
    body: result.stream,
    contentType: result.blob.contentType,
    etag: result.blob.etag,
    degraded: false,
  };
}

async function readThumbnail(
  pathname: string,
  ifNoneMatch: string | undefined
): Promise<PrivateImageResult | null> {
  const stored = await readOriginal(thumbnailPathname(pathname), ifNoneMatch);
  if (stored) {
    return stored;
  }

  // Images uploaded before thumbnails existed: build it once, then it is stored.
  const original = await get(pathname, { access: BLOB_STORE_ACCESS });
  if (!original || original.statusCode !== 200) {
    return null;
  }

  const originalBytes = new Uint8Array(
    await new Response(original.stream).arrayBuffer()
  );

  try {
    const thumbnail = await storeThumbnail(pathname, originalBytes);
    return {
      status: 200,
      body: thumbnail.bytes,
      contentType: "image/webp",
      etag: thumbnail.etag,
      degraded: false,
    };
  } catch {
    return {
      status: 200,
      body: originalBytes,
      contentType: original.blob.contentType,
      etag: original.blob.etag,
      degraded: true,
    };
  }
}

/**
 * Reads a private image for the authenticated proxies. Callers must have
 * checked the pathname belongs to the requester.
 */
export function getPrivateImage(
  pathname: string,
  {
    variant = "original",
    ifNoneMatch,
  }: { readonly variant?: ImageVariant; readonly ifNoneMatch?: string } = {}
): Promise<PrivateImageResult | null> {
  ensureBlobToken();

  if (variant === "thumb" && !isThumbnailPathname(pathname)) {
    return readThumbnail(pathname, ifNoneMatch);
  }

  return readOriginal(pathname, ifNoneMatch);
}

/**
 * Blob keys are never reused (each upload adds a timestamp), so a URL that
 * names one blob can be cached for good by the browser that fetched it.
 */
export function privateImageCacheControl(immutable: boolean): string {
  return immutable
    ? `private, max-age=${DEFAULT_CACHE_MAX_AGE}, immutable`
    : "private, no-cache";
}

export {
  brandedPwaIconUrls,
  LOADZONE_PWA_ICON_URLS,
  pwaIconOpaqueHash,
  resolvePwaIconUrls,
} from "./pwa-icon-paths";

export {
  type ImageVariant,
  isPrivateImagePathname,
  parseImageVariant,
  resolveStorageUrl,
  thumbnailPathname,
  toBlobDeleteTarget,
} from "./shared";
