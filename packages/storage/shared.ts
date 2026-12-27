const PRIVATE_BLOB_ROUTE = "/api/blob";
const PRIVATE_BLOB_PREFIX = `${PRIVATE_BLOB_ROUTE}?pathname=`;

/**
 * `original` is the uploaded file. `thumb` is a small WebP for avatars and
 * logos (shortest edge 320 px), generated at upload or on first request.
 */
export type ImageVariant = "original" | "thumb";

const THUMBNAIL_SUFFIX = ".thumb.webp";

function isAbsoluteUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

const LEADING_SLASHES_PATTERN = /^\/+/;

function getPathnameFromUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.pathname.replace(LEADING_SLASHES_PATTERN, "") || null;
  } catch {
    return null;
  }
}

/** Deterministic, so a thumbnail never needs its own database column. */
export function thumbnailPathname(pathname: string): string {
  return pathname.endsWith(THUMBNAIL_SUFFIX)
    ? pathname
    : `${pathname}${THUMBNAIL_SUFFIX}`;
}

export function isThumbnailPathname(pathname: string): boolean {
  return pathname.endsWith(THUMBNAIL_SUFFIX);
}

export function parseImageVariant(value: string | null): ImageVariant {
  return value === "thumb" ? "thumb" : "original";
}

/**
 * Returns the display URL for a stored image reference. Private blobs go
 * through the authenticated proxy; public absolute URLs are returned as is
 * because they have no thumbnail.
 */
export function resolveStorageUrl(
  value: string | null | undefined,
  variant: ImageVariant = "original"
): string | null {
  if (!value) {
    return null;
  }

  let pathname: string | null;
  if (value.startsWith(PRIVATE_BLOB_PREFIX)) {
    pathname = toBlobDeleteTarget(value);
  } else if (isAbsoluteUrl(value)) {
    if (!value.includes(".private.blob.vercel-storage.com/")) {
      return value;
    }
    pathname = getPathnameFromUrl(value);
  } else {
    pathname = value;
  }

  if (!pathname) {
    return null;
  }

  const url = `${PRIVATE_BLOB_PREFIX}${encodeURIComponent(pathname)}`;
  return variant === "thumb" ? `${url}&variant=thumb` : url;
}

export function isPrivateImagePathname(
  value: string | null | undefined
): boolean {
  if (!value || isAbsoluteUrl(value)) {
    return false;
  }

  return (
    value.startsWith("clubs/") ||
    value.startsWith("teams/") ||
    value.startsWith("users/")
  );
}

/** Normalize DB/proxy/absolute blob refs to a pathname or absolute URL `del()` accepts. */
export function toBlobDeleteTarget(value: string): string {
  if (value.startsWith(PRIVATE_BLOB_PREFIX)) {
    const encoded = value.slice(PRIVATE_BLOB_PREFIX.length);
    const ampersand = encoded.indexOf("&");
    return decodeURIComponent(
      ampersand === -1 ? encoded : encoded.slice(0, ampersand)
    );
  }

  if (value.includes(".private.blob.vercel-storage.com/")) {
    return getPathnameFromUrl(value) ?? value;
  }

  return value;
}
