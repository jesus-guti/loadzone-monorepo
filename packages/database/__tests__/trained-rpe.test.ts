import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  INLINE_TRAINED_RPE_ERROR,
  inlineTrainedRpeLines,
  isTrainedRpe,
  meanTrainedRpe,
} from "../trained-rpe";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.."
);

const SOURCE_FILE = /\.tsx?$/;
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  ".turbo",
  "coverage",
  ".cache",
]);

function isTestFile(filePath: string): boolean {
  return (
    filePath.includes(`${path.sep}__tests__${path.sep}`) ||
    filePath.endsWith(".test.ts") ||
    filePath.endsWith(".test.tsx") ||
    filePath.endsWith(".spec.ts") ||
    filePath.endsWith(".spec.tsx")
  );
}

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!existsSync(path.join(full, ".git"))) {
        found.push(...sourceFiles(full));
      }
      continue;
    }
    if (
      entry.isFile() &&
      SOURCE_FILE.test(entry.name) &&
      !entry.name.endsWith(".d.ts") &&
      !isTestFile(full)
    ) {
      found.push(full);
    }
  }
  return found;
}

function repoViolations(): string[] {
  const violations: string[] = [];
  for (const file of sourceFiles(repoRoot)) {
    const text = readFileSync(file, "utf8");
    for (const line of inlineTrainedRpeLines(text)) {
      violations.push(
        `${path.relative(repoRoot, file)}:${line} ${INLINE_TRAINED_RPE_ERROR}`
      );
    }
  }
  return violations;
}

describe("trained RPE", () => {
  it("leaves 0 out of the mean and returns null when every report is 0", () => {
    expect(isTrainedRpe(0)).toBe(false);
    expect(isTrainedRpe(null)).toBe(false);
    expect(isTrainedRpe(6)).toBe(true);
    expect(meanTrainedRpe([6, 0, 8])).toBe(7);
    expect(meanTrainedRpe([0, 0])).toBeNull();
    expect(meanTrainedRpe([null, undefined])).toBeNull();
  });

  it("flags the #109 Carga filter and the #110 rpeAvg7d filter", () => {
    const cargaFilter = "if (rpe === undefined || rpe === 0) {";
    const cronFilter = "(e.rpe ? [e.rpe] : [])";
    expect(inlineTrainedRpeLines(cargaFilter)).toEqual([1]);
    expect(inlineTrainedRpeLines(cronFilter)).toEqual([1]);
    expect(INLINE_TRAINED_RPE_ERROR).toContain("@repo/database/trained-rpe");
  });

  it("rejects a second inline RPE 0 filter anywhere in the repo", () => {
    expect(repoViolations()).toEqual([]);
  });
});
