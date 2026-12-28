import sharp from "sharp";
import { expect, it } from "vitest";
import { generatePwaIcon } from "../pwa-icon-generate";

it.each([
  ["180.png", 180],
  ["192.png", 192],
  ["512.png", 512],
  ["512-maskable.png", 512],
] as const)("renders %s as an opaque %i px PNG", async (filename, size) => {
  const logoBytes = await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: 200, g: 40, b: 40, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

  const icon = await sharp(
    await generatePwaIcon(logoBytes, filename)
  ).metadata();

  expect(icon).toMatchObject({
    format: "png",
    hasAlpha: false,
    height: size,
    width: size,
  });
});
