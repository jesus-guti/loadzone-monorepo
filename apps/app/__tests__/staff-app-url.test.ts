import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_APP_URL: "https://app.test/" },
}));

import {
  staffAppUrl,
  staffInviteAcceptUrl,
  staffPasswordResetUrl,
} from "../lib/staff-app-url";

const STAFF_APP_URL_OWNER = "lib/staff-app-url.ts";
const INLINE_STAFF_APP_URL_ERROR =
  "Staff app URLs live in apps/app/lib/staff-app-url. Import staffAppUrl from @/lib/staff-app-url instead of trimming NEXT_PUBLIC_APP_URL again.";

const appRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const SOURCE_FILE = /\.tsx?$/;
const INLINE_APP_URL_TRIM = /NEXT_PUBLIC_APP_URL\.replace/;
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

function inlineStaffAppUrls(): string[] {
  const violations: string[] = [];
  for (const file of sourceFiles(appRoot)) {
    const relative = path.relative(appRoot, file);
    if (relative === STAFF_APP_URL_OWNER) {
      continue;
    }
    const text = readFileSync(file, "utf8");
    if (INLINE_APP_URL_TRIM.test(text)) {
      violations.push(`${relative} ${INLINE_STAFF_APP_URL_ERROR}`);
    }
  }
  return violations;
}

describe("staff app URL owner", () => {
  it("strips a trailing slash before joining the path", () => {
    expect(staffAppUrl("/invite/abc")).toBe("https://app.test/invite/abc");
    expect(staffInviteAcceptUrl("abc")).toBe("https://app.test/invite/abc");
    expect(staffPasswordResetUrl("abc")).toBe(
      "https://app.test/reset-password/abc"
    );
  });

  it("keeps NEXT_PUBLIC_APP_URL trimming in apps/app/lib/staff-app-url", () => {
    expect(inlineStaffAppUrls()).toEqual([]);
    expect(INLINE_STAFF_APP_URL_ERROR).toContain("@/lib/staff-app-url");
  });
});
