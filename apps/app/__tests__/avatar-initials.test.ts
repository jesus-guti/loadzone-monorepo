import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { avatarInitials } from "../lib/name-initials";

const AVATAR_INITIALS_OWNER = "lib/name-initials.ts";
const INLINE_AVATAR_INITIALS_ERROR =
  "Avatar initials live in apps/app/lib/name-initials. Import avatarInitials from @/lib/name-initials instead of slicing the email again.";

const appRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const SOURCE_FILE = /\.tsx?$/;
const EMAIL_INITIALS_SLICE = /\.slice\(\s*0\s*,\s*2\s*\)\.toUpperCase\(\)/;
const SKIP_DIRS = new Set(["node_modules", ".next", "coverage"]);

function isTestFile(filePath: string): boolean {
  return (
    filePath.includes(`${path.sep}__tests__${path.sep}`) ||
    filePath.endsWith(".test.ts") ||
    filePath.endsWith(".test.tsx")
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

function inlineEmailInitials(): string[] {
  const violations: string[] = [];
  for (const file of sourceFiles(appRoot)) {
    const relative = path.relative(appRoot, file);
    if (relative === AVATAR_INITIALS_OWNER) {
      continue;
    }
    const lines = readFileSync(file, "utf8").split("\n");
    for (const [index, line] of lines.entries()) {
      if (EMAIL_INITIALS_SLICE.test(line)) {
        violations.push(
          `${relative}:${index + 1} ${INLINE_AVATAR_INITIALS_ERROR}`
        );
      }
    }
  }
  return violations;
}

describe("avatar initials owner", () => {
  it("falls back to the email when the name has no letters", () => {
    expect(avatarInitials("Ana García", "ana@club.test")).toBe("AG");
    expect(avatarInitials("", "ana@club.test")).toBe("AN");
    expect(avatarInitials(null, null)).toBe("U");
  });

  it("keeps name-or-email initials in apps/app/lib/name-initials", () => {
    expect(inlineEmailInitials()).toEqual([]);
    expect(INLINE_AVATAR_INITIALS_ERROR).toContain("@/lib/name-initials");
    expect(INLINE_AVATAR_INITIALS_ERROR).toContain("avatarInitials");
  });
});
