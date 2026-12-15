import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { renderThumbnail, THUMBNAIL_EDGE_PX } from "../image-thumbnail";

function solid(width: number, height: number, alpha = 1): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 200, g: 40, b: 40, alpha },
    },
  })
    .png()
    .toBuffer();
}

describe("renderThumbnail", () => {
  it("shrinks the shortest edge to the thumbnail size as WebP", async () => {
    const thumb = await renderThumbnail(await solid(2048, 1365));
    const meta = await sharp(thumb).metadata();

    expect(meta.format).toBe("webp");
    expect(meta.height).toBe(THUMBNAIL_EDGE_PX);
    expect(meta.width).toBe(480);
  });

  it("never upscales a small image", async () => {
    const meta = await sharp(
      await renderThumbnail(await solid(120, 90))
    ).metadata();

    expect(meta.width).toBe(120);
    expect(meta.height).toBe(90);
  });

  it("keeps transparency for logos", async () => {
    const thumb = await renderThumbnail(await solid(1000, 1000, 0));
    const { data } = await sharp(thumb)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    expect((await sharp(thumb).metadata()).hasAlpha).toBe(true);
    expect(data[3]).toBe(0);
  });

  it("applies EXIF orientation and drops the metadata", async () => {
    const rotated = await sharp(await solid(1200, 800))
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const meta = await sharp(await renderThumbnail(rotated)).metadata();

    expect(meta.width).toBe(THUMBNAIL_EDGE_PX);
    expect(meta.height).toBe(480);
    expect(meta.orientation).toBeUndefined();
    expect(meta.exif).toBeUndefined();
  });
});
