import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { csvDocument, csvField } from "../lib/csv-field";

const CSV_FIELD_OWNER = "lib/csv-field.ts";
const INLINE_CSV_FIELD_ERROR =
  "CSV field escaping lives in apps/app/lib/csv-field. Import csvField from @/lib/csv-field instead of defining it again.";

const appRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const SOURCE_FILE = /\.tsx?$/;
const CSV_FIELD_DEFINITION = /\bfunction csvField\b/;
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

function csvFieldDefinitions(): string[] {
  const definitions: string[] = [];
  for (const file of sourceFiles(appRoot)) {
    const relative = path.relative(appRoot, file);
    if (relative === CSV_FIELD_OWNER) {
      continue;
    }
    const text = readFileSync(file, "utf8");
    if (CSV_FIELD_DEFINITION.test(text)) {
      definitions.push(`${relative} ${INLINE_CSV_FIELD_ERROR}`);
    }
  }
  return definitions;
}

describe("csv field owner", () => {
  it("quotes fields that contain the Excel (es) separators", () => {
    expect(csvField("Bea; Ruiz")).toBe('"Bea; Ruiz"');
    expect(csvField('He said "hola"')).toBe('"He said ""hola"""');
    expect(csvField("Ana")).toBe("Ana");
    expect(csvDocument(["Jugador;Fecha"])).toBe("\uFEFFJugador;Fecha\r\n");
  });

  it("keeps Excel CSV escaping in apps/app/lib/csv-field", () => {
    expect(csvFieldDefinitions()).toEqual([]);
    expect(INLINE_CSV_FIELD_ERROR).toContain("@/lib/csv-field");
  });
});
