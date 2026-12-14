import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  COPIED_NAME_INITIALS_ERROR,
  copiedNameInitialsLines,
  nameInitials,
} from "../lib/name-initials";

const appRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const canonicalPath = path.join(appRoot, "lib/name-initials.ts");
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
    for (const line of copiedNameInitialsLines(text)) {
      violations.push(
        `${path.relative(appRoot, file)}:${line} ${rows[line - 1]} ${COPIED_NAME_INITIALS_ERROR}`
      );
    }
  }
  return violations;
}

const COPIED_BLOCK = `
  return name
    .trim()
    .split(/\\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
`;

describe("name initials", () => {
  it("uses the first letter of the first two words", () => {
    expect(nameInitials("Marcos Gil Pérez")).toBe("MG");
    expect(nameInitials("Ana García")).toBe("AG");
    expect(nameInitials("Iván")).toBe("I");
    expect(nameInitials("   ")).toBe("");
    expect(nameInitials("")).toBe("");
  });

  it("flags the lineup and dashboard copies", () => {
    expect(copiedNameInitialsLines(COPIED_BLOCK)).toEqual([4]);
    expect(COPIED_NAME_INITIALS_ERROR).toContain("@/lib/name-initials");
  });

  it("keeps the split in lib/name-initials.ts only", () => {
    const canonical = readFileSync(canonicalPath, "utf8").split("\n");
    const hits = copiedNameInitialsLines(canonical.join("\n")).map(
      (line) => canonical[line - 1]
    );
    expect(hits).toEqual(["    .split(NAME_WORD)"]);
    expect(violationsOutsideCanonical()).toEqual([]);
  });
});
