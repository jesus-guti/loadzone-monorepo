import { beforeEach, describe, expect, it, vi } from "vitest";

const putMock = vi.fn();
const delMock = vi.fn();
const getMock = vi.fn();
const renderThumbnailMock = vi.fn();

vi.mock("@vercel/blob", () => ({
  put: (...args: unknown[]) => putMock(...args),
  del: (...args: unknown[]) => delMock(...args),
  get: (...args: unknown[]) => getMock(...args),
}));

vi.mock("../keys", () => ({
  keys: () => ({
    BLOB_READ_WRITE_TOKEN: "test-blob-token",
  }),
}));

vi.mock("../image-validation", () => ({
  validateImageFile: vi.fn(() => Promise.resolve()),
}));

vi.mock("../image-thumbnail", () => ({
  renderThumbnail: (...args: unknown[]) => renderThumbnailMock(...args),
}));

const ORIGINAL = "teams/t-1/players/p-1/1-photo.webp";
const THUMB = `${ORIGINAL}.thumb.webp`;

function pngFile(): File {
  return new File([Uint8Array.from([0x89, 0x50, 0x4e, 0x47])], "logo.png", {
    type: "image/png",
  });
}

function blobStream(bytes: number[]): ReadableStream<Uint8Array> {
  return new Response(Uint8Array.from(bytes))
    .body as ReadableStream<Uint8Array>;
}

function putPaths(): string[] {
  return putMock.mock.calls.map((call) => call[0] as string);
}

describe("uploadImage", () => {
  beforeEach(() => {
    putMock.mockReset();
    delMock.mockReset();
    getMock.mockReset();
    renderThumbnailMock.mockReset();
    putMock.mockImplementation((pathname: string) =>
      Promise.resolve({ pathname, url: `https://x/${pathname}`, etag: "e" })
    );
    renderThumbnailMock.mockResolvedValue(Buffer.from([1, 2, 3]));
  });

  it("stores a private original and its thumbnail next to it", async () => {
    const { uploadImage } = await import("../index");

    const result = await uploadImage({ file: pngFile(), objectKey: ORIGINAL });

    expect(putPaths()).toEqual([ORIGINAL, THUMB]);
    for (const call of putMock.mock.calls) {
      expect((call[2] as { access: string }).access).toBe("private");
    }
    expect(result.url).toBe(
      "/api/blob?pathname=teams%2Ft-1%2Fplayers%2Fp-1%2F1-photo.webp"
    );
  });

  it("still succeeds when the thumbnail cannot be rendered", async () => {
    renderThumbnailMock.mockRejectedValue(new Error("corrupt"));
    const { uploadImage } = await import("../index");

    const result = await uploadImage({ file: pngFile(), objectKey: ORIGINAL });

    expect(putPaths()).toEqual([ORIGINAL]);
    expect(result.pathname).toBe(ORIGINAL);
  });

  it("keeps the new image when the old thumbnail is missing", async () => {
    const { uploadImage } = await import("../index");
    delMock
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("missing"));
    const result = await uploadImage({
      file: pngFile(),
      objectKey: ORIGINAL,
      previousUrl: "clubs/a/logo.png",
    });
    expect(delMock.mock.calls.map(([path]) => path)).toEqual([
      "clubs/a/logo.png",
      "clubs/a/logo.png.thumb.webp",
    ]);
    expect(result.pathname).toBe(ORIGINAL);
  });

  it("deletes the previous original and its thumbnail", async () => {
    const { uploadImage } = await import("../index");
    const previous = "teams/t-1/players/p-1/0-photo.jpg";

    await uploadImage({
      file: pngFile(),
      objectKey: ORIGINAL,
      previousUrl: `/api/blob?pathname=${encodeURIComponent(previous)}`,
    });

    expect(delMock.mock.calls.map((call) => call[0])).toEqual([
      previous,
      `${previous}.thumb.webp`,
    ]);
  });
});

describe("getPrivateImage", () => {
  beforeEach(() => {
    putMock.mockReset();
    getMock.mockReset();
    renderThumbnailMock.mockReset();
  });

  it("serves the original with private access", async () => {
    getMock.mockResolvedValue({
      statusCode: 200,
      stream: blobStream([9]),
      blob: { etag: "orig", contentType: "image/webp" },
    });
    const { getPrivateImage } = await import("../index");

    const result = await getPrivateImage(ORIGINAL);

    expect(getMock).toHaveBeenCalledWith(ORIGINAL, {
      access: "private",
      ifNoneMatch: undefined,
    });
    expect(result).toMatchObject({
      status: 200,
      etag: "orig",
      degraded: false,
    });
  });

  it("serves a stored thumbnail without touching the original", async () => {
    getMock.mockResolvedValue({
      statusCode: 304,
      stream: null,
      blob: { etag: "thumb" },
    });
    const { getPrivateImage } = await import("../index");

    const result = await getPrivateImage(ORIGINAL, {
      variant: "thumb",
      ifNoneMatch: "thumb",
    });

    expect(getMock).toHaveBeenCalledTimes(1);
    expect(getMock.mock.calls[0]?.[0]).toBe(THUMB);
    expect(result).toEqual({ status: 304, etag: "thumb", degraded: false });
  });

  it("builds and stores a missing thumbnail from the original", async () => {
    getMock.mockImplementation((pathname: string) =>
      Promise.resolve(
        pathname === THUMB
          ? null
          : {
              statusCode: 200,
              stream: blobStream([1, 2]),
              blob: { etag: "orig", contentType: "image/jpeg" },
            }
      )
    );
    renderThumbnailMock.mockResolvedValue(Buffer.from([7, 7]));
    putMock.mockResolvedValue({ pathname: THUMB, etag: "new-thumb" });
    const { getPrivateImage } = await import("../index");

    const result = await getPrivateImage(ORIGINAL, { variant: "thumb" });

    expect(putPaths()).toEqual([THUMB]);
    expect(putMock.mock.calls[0]?.[2]).toMatchObject({ allowOverwrite: true });
    expect(result).toMatchObject({
      status: 200,
      contentType: "image/webp",
      etag: "new-thumb",
      degraded: false,
    });
  });

  it("falls back to the original, uncached, when the thumbnail fails", async () => {
    getMock.mockImplementation((pathname: string) =>
      Promise.resolve(
        pathname === THUMB
          ? null
          : {
              statusCode: 200,
              stream: blobStream([1, 2]),
              blob: { etag: "orig", contentType: "image/jpeg" },
            }
      )
    );
    renderThumbnailMock.mockRejectedValue(new Error("corrupt"));
    const { getPrivateImage, privateImageCacheControl } = await import(
      "../index"
    );

    const result = await getPrivateImage(ORIGINAL, { variant: "thumb" });

    expect(result).toMatchObject({
      status: 200,
      contentType: "image/jpeg",
      degraded: true,
    });
    expect(privateImageCacheControl(false)).toBe("private, no-cache");
  });

  it("returns null when the original does not exist", async () => {
    getMock.mockResolvedValue(null);
    const { getPrivateImage } = await import("../index");

    expect(await getPrivateImage(ORIGINAL, { variant: "thumb" })).toBeNull();
  });
});

describe("storage URLs", () => {
  it("unwraps proxy and private absolute URLs to pathname", async () => {
    const { toBlobDeleteTarget } = await import("../shared");

    expect(toBlobDeleteTarget("/api/blob?pathname=clubs%2Fa%2Flogo.png")).toBe(
      "clubs/a/logo.png"
    );
    expect(
      toBlobDeleteTarget(
        "/api/blob?pathname=clubs%2Fa%2Flogo.png&variant=thumb"
      )
    ).toBe("clubs/a/logo.png");
    expect(
      toBlobDeleteTarget(
        "https://example.private.blob.vercel-storage.com/clubs/a/logo.png"
      )
    ).toBe("clubs/a/logo.png");
    expect(toBlobDeleteTarget("clubs/a/logo.png")).toBe("clubs/a/logo.png");
  });

  it("resolves the thumbnail variant only for private blobs", async () => {
    const { resolveStorageUrl } = await import("../shared");
    const stored = "/api/blob?pathname=clubs%2Fa%2Flogo.png";

    expect(resolveStorageUrl(stored)).toBe(stored);
    expect(resolveStorageUrl(stored, "thumb")).toBe(`${stored}&variant=thumb`);
    expect(resolveStorageUrl("clubs/a/logo.png", "thumb")).toBe(
      `${stored}&variant=thumb`
    );
    expect(resolveStorageUrl("https://cdn.example.com/logo.png", "thumb")).toBe(
      "https://cdn.example.com/logo.png"
    );
    expect(resolveStorageUrl(null, "thumb")).toBeNull();
  });
});
