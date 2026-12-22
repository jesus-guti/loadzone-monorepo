import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DUPLICATE_MINUTE_DEFAULT_ERROR,
  duplicateMinuteDefaultLines,
  FULL_MATCH_LENGTH_DEFAULT,
  SHARED_SESSION_MINUTES_DEFAULT,
} from "../session-minutes";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.."
);
const canonicalPath = path.join(
  repoRoot,
  "packages/database/session-minutes.ts"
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

function violationsOutsideCanonical(): string[] {
  const violations: string[] = [];
  for (const file of sourceFiles(repoRoot)) {
    if (file === canonicalPath) {
      continue;
    }
    const text = readFileSync(file, "utf8");
    const rows = text.split("\n");
    for (const line of duplicateMinuteDefaultLines(text)) {
      violations.push(
        `${path.relative(repoRoot, file)}:${line} ${rows[line - 1]} ${DUPLICATE_MINUTE_DEFAULT_ERROR}`
      );
    }
  }
  return violations;
}

describe("session minute defaults", () => {
  it("uses 80 shared minutes and a 95 minute match", () => {
    expect(SHARED_SESSION_MINUTES_DEFAULT).toBe(80);
    expect(FULL_MATCH_LENGTH_DEFAULT).toBe(95);
  });

  it("flags the copied 80 and 95 defaults", () => {
    for (const line of [
      "export const SESSION_MINUTES = 80;",
      "export const MATCH_MINUTES = 95;",
      "export const DEFAULT_SHARED_MINUTES = 80;",
      "export const UNLOGGED_MATCH_MINUTES = 95;",
    ]) {
      expect(duplicateMinuteDefaultLines(line)).toEqual([1]);
    }
    expect(DUPLICATE_MINUTE_DEFAULT_ERROR).toContain(
      "@repo/database/session-minutes"
    );
  });

  it("keeps the 80 and 95 defaults in session-minutes.ts only", () => {
    const canonical = readFileSync(canonicalPath, "utf8").split("\n");
    const hits = duplicateMinuteDefaultLines(canonical.join("\n")).map(
      (line) => canonical[line - 1]
    );
    expect(hits).toEqual([
      "export const SHARED_SESSION_MINUTES_DEFAULT = 80;",
      "export const FULL_MATCH_LENGTH_DEFAULT = 95;",
    ]);
    expect(violationsOutsideCanonical()).toEqual([]);
  });
});
