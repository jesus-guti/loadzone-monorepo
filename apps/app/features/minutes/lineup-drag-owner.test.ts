import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  COPIED_LINEUP_PLAYER_DRAG_ERROR,
  copiedLineupPlayerDragLines,
} from "./pitch";

const appRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const canonicalPath = path.join(appRoot, "features/minutes/pitch.tsx");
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
  for (const file of sourceFiles(appRoot)) {
    if (file === canonicalPath) {
      continue;
    }
    const text = readFileSync(file, "utf8");
    const rows = text.split("\n");
    for (const line of copiedLineupPlayerDragLines(text)) {
      violations.push(
        `${path.relative(appRoot, file)}:${line} ${rows[line - 1]} ${COPIED_LINEUP_PLAYER_DRAG_ERROR}`
      );
    }
  }
  return violations;
}

const COPIED_BLOCK =
  "const drag = useDraggable({ id: playerDragId(playerId) });";

describe("lineup player drag", () => {
  it("names useLineupPlayerDrag when the call is copied", () => {
    expect(copiedLineupPlayerDragLines(COPIED_BLOCK)).toEqual([1]);
    expect(COPIED_LINEUP_PLAYER_DRAG_ERROR).toContain("useLineupPlayerDrag");
  });

  it("keeps useDraggable(playerDragId) inside useLineupPlayerDrag only", () => {
    expect(violationsOutsideCanonical()).toEqual([]);
    const canonical = readFileSync(canonicalPath, "utf8").split("\n");
    const hits = copiedLineupPlayerDragLines(canonical.join("\n")).map((line) =>
      canonical[line - 1]?.trim()
    );
    expect(hits).toEqual([
      "const drag = useDraggable({ id: playerDragId(playerId) });",
    ]);
  });
});
