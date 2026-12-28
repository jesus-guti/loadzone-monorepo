import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const script = `
import { parseGpsSession, parseMatchSheet } from "@repo/football-data";

const names = ["valid", "incomplete", "corrected"];
const load = async (name) =>
  (await import("@repo/football-data/examples/" + name + ".json", { with: { type: "json" } })).default;
const results = [];
for (const [kind, parse] of [["match-sheet", parseMatchSheet], ["gps-session", parseGpsSession]]) {
  for (const name of names) {
    const { ok, data } = parse(await load(kind + "." + name));
    results.push([ok, data.id, data.revision]);
  }
}
results.push(parseMatchSheet({ id: "match-fictional-broken" }).record);
console.log(JSON.stringify(results));
`;

it("serves plain Node outside the repository", () => {
  const consumer = mkdtempSync(join(tmpdir(), "football-data-consumer-"));
  try {
    mkdirSync(join(consumer, "node_modules", "@repo"), { recursive: true });
    symlinkSync(
      fileURLToPath(new URL("..", import.meta.url)),
      join(consumer, "node_modules", "@repo", "football-data")
    );
    writeFileSync(join(consumer, "consumer.mjs"), script);

    const output = execFileSync(process.execPath, ["consumer.mjs"], {
      cwd: consumer,
      encoding: "utf8",
      env: {},
      stdio: "pipe",
    });

    expect(JSON.parse(output)).toEqual([
      [true, "match-fictional-001", 1],
      [true, "match-fictional-002", 1],
      [true, "match-fictional-002", 2],
      [true, "activity-fictional-001", 1],
      [true, "activity-fictional-002", 1],
      [true, "activity-fictional-002", 2],
      { source: null, id: "match-fictional-broken", revision: null },
    ]);
  } finally {
    rmSync(consumer, { recursive: true, force: true });
  }
});
