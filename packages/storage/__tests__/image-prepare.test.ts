import { describe, expect, it, vi } from "vitest";
import {
  encodeWithinBudget,
  formatFileSize,
  scaleToFit,
} from "../image-prepare";

const KB = 1024;
const MB = 1024 * KB;

describe("scaleToFit", () => {
  it("shrinks the longest edge and keeps the aspect ratio", () => {
    expect(scaleToFit(4000, 3000, 1024)).toEqual({ width: 1024, height: 768 });
    expect(scaleToFit(3000, 4000, 1024)).toEqual({ width: 768, height: 1024 });
  });

  it("keeps images that already fit", () => {
    expect(scaleToFit(800, 600, 1024)).toEqual({ width: 800, height: 600 });
  });
});

describe("encodeWithinBudget", () => {
  it("returns the first encoding that fits and stops trying the rest", async () => {
    const encode = vi.fn(async (step: { quality: number }) => {
      const size = step.quality > 0.8 ? 2 * MB : 300 * KB;
      return new Blob([new Uint8Array(size)]);
    });

    const blob = await encodeWithinBudget({
      budgetBytes: 900 * KB,
      steps: [
        { maxEdgePx: 1024, quality: 0.9 },
        { maxEdgePx: 1024, quality: 0.7 },
        { maxEdgePx: 800, quality: 0.7 },
      ],
      encode,
    });

    expect(blob.size).toBe(300 * KB);
    expect(encode).toHaveBeenCalledTimes(2);
  });

  it("fails with a recovery message when no step fits the budget", async () => {
    const encode = async () => new Blob([new Uint8Array(2 * MB)]);

    await expect(
      encodeWithinBudget({
        budgetBytes: 900 * KB,
        steps: [{ maxEdgePx: 1024, quality: 0.7 }],
        encode,
      })
    ).rejects.toThrow(
      "No pudimos reducir esta foto lo suficiente. Prueba con otra imagen."
    );
  });
});

describe("formatFileSize", () => {
  it("uses MB with one decimal for large files", () => {
    expect(formatFileSize(Math.round(8.2 * MB))).toBe("8,2 MB");
  });

  it("uses KB for small files", () => {
    expect(formatFileSize(410 * KB)).toBe("410 KB");
  });
});
