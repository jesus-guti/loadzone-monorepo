import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const sessionDetailPage = join(
  dirname(fileURLToPath(import.meta.url)),
  "../app/(authenticated)/sessions/[sessionId]/page.tsx"
);

describe("session detail exercise removal (JES-144)", () => {
  it("does not render an exercises section", () => {
    const source = readFileSync(sessionDetailPage, "utf8");

    expect(source).not.toContain("Ejercicios");
    expect(source).not.toContain("ejercicios asignados");
  });
});
