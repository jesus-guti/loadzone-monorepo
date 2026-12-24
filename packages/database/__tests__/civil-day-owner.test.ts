import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  civilDaysBetween,
  DUPLICATE_CIVIL_DAY_ERROR,
  duplicateCivilDayLines,
} from "../recoverable-streak";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.."
);
const canonicalPath = path.join(
  repoRoot,
  "packages/database/recoverable-streak.ts"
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
      found.push(...sourceFiles(full));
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
    for (const line of duplicateCivilDayLines(text)) {
      violations.push(
        `${path.relative(repoRoot, file)}:${line} ${rows[line - 1]} ${DUPLICATE_CIVIL_DAY_ERROR}`
      );
    }
  }
  return violations;
}

describe("civil day owner", () => {
  it("counts whole civil days", () => {
    expect(civilDaysBetween("2026-12-13", "2026-12-19")).toBe(6);
    expect(civilDaysBetween("2026-08-17", "2026-08-23")).toBe(6);
    expect(civilDaysBetween("2026-03-29", "2026-03-29")).toBe(0);
  });

  it("flags a copied addCivilDays, daysBetween, or civilDateInTimeZone", () => {
    for (const line of [
      "function daysBetween(earlier: string, later: string): number {",
      "export function addCivilDays(iso: string, days: number): string {",
      "export function civilDateInTimeZone(now: Date, timeZone: string): string {",
    ]) {
      expect(duplicateCivilDayLines(line)).toEqual([1]);
    }
    expect(DUPLICATE_CIVIL_DAY_ERROR).toContain(
      "@repo/database/recoverable-streak"
    );
  });

  it("keeps addCivilDays in recoverable-streak.ts only", () => {
    const canonical = readFileSync(canonicalPath, "utf8").split("\n");
    const hits = duplicateCivilDayLines(canonical.join("\n")).map(
      (line) => canonical[line - 1]
    );
    expect(hits).toEqual([
      "export function addCivilDays(isoDate: string, days: number): string {",
    ]);
    expect(violationsOutsideCanonical()).toEqual([]);
  });
});
