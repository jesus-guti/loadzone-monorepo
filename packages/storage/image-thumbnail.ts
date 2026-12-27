import sharp from "sharp";

/**
 * Shortest edge of a thumbnail. The largest avatar in the staff app is 96 CSS
 * px, so 320 px stays sharp at 3x density with any `object-cover` crop.
 */
export const THUMBNAIL_EDGE_PX = 320;

const THUMBNAIL_QUALITY = 78;

/**
 * Applies EXIF orientation, drops metadata (sharp strips it by default),
 * keeps transparency, and never upscales.
 */
export function renderThumbnail(input: Uint8Array): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({
      width: THUMBNAIL_EDGE_PX,
      height: THUMBNAIL_EDGE_PX,
      fit: "outside",
      withoutEnlargement: true,
    })
    .webp({ quality: THUMBNAIL_QUALITY })
    .toBuffer();
}
