import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolveTeamTimeZone } from "../team-time";

const INLINE_TEAM_TIME_ZONE_ERROR =
  'Team timezone fallback lives in @repo/database/team-time. Use resolveTeamTimeZone instead of writing || "Europe/Madrid".';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.."
);
const SOURCE_FILE = /\.tsx?$/;
const INLINE_MADRID_FALLBACK = /\|\|\s*["']Europe\/Madrid["']/;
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

function inlineMadridFallbacks(): string[] {
  const violations: string[] = [];
  for (const file of sourceFiles(repoRoot)) {
    const relative = path.relative(repoRoot, file);
    if (relative === "packages/database/team-time.ts") {
      continue;
    }
    const lines = readFileSync(file, "utf8").split("\n");
    for (const [index, line] of lines.entries()) {
      if (INLINE_MADRID_FALLBACK.test(line)) {
        violations.push(
          `${relative}:${index + 1} ${INLINE_TEAM_TIME_ZONE_ERROR}`
        );
      }
    }
  }
  return violations;
}

describe("team timezone owner", () => {
  it("falls back to Europe/Madrid when the stored zone is empty or invalid", () => {
    expect(resolveTeamTimeZone("Atlantic/Canary")).toBe("Atlantic/Canary");
    expect(resolveTeamTimeZone("")).toBe("Europe/Madrid");
    expect(resolveTeamTimeZone("Not/AZone")).toBe("Europe/Madrid");
  });

  it("rejects an inline Europe/Madrid fallback outside the owner", () => {
    expect(inlineMadridFallbacks()).toEqual([]);
    expect(INLINE_TEAM_TIME_ZONE_ERROR).toContain("@repo/database/team-time");
    expect(INLINE_TEAM_TIME_ZONE_ERROR).toContain("resolveTeamTimeZone");
  });
});
