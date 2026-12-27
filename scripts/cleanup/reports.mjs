import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const env = {
  DATABASE_URL: "postgresql://knip@127.0.0.1:5432/unused",
  ...process.env,
};
execFileSync("pnpm", ["--filter", "@repo/database", "build"], {
  env,
  stdio: "inherit",
});

const output = mkdtempSync(join(tmpdir(), "loadzone-cleanup-"));
console.log("Analysis reports", output);
const knip = spawnSync("knip", ["--no-progress", "--reporter", "json"], {
  env,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
  maxBuffer: 32 * 1024 * 1024,
});
if (![0, 1].includes(knip.status)) {
  throw knip.error ?? new Error("Knip failed");
}
const report = JSON.parse(knip.stdout.slice(knip.stdout.search(/^\{/m)));
if (!(Array.isArray(report.files) && Array.isArray(report.issues))) {
  throw new Error("Missing Knip results");
}
writeFileSync(join(output, "knip.json"), JSON.stringify(report, null, 2));
console.log(
  "Knip file candidates",
  report.files.length,
  "issue records",
  report.issues.length
);
execFileSync(
  "jscpd",
  [
    "--min-lines",
    "5",
    "--min-tokens",
    "50",
    "--max-lines",
    "5000",
    "--max-size",
    "1mb",
    "--mode",
    "mild",
    "--reporters",
    "json",
    "--output",
    output,
    "--ignore",
    "**/node_modules/**,**/.turbo/**,**/.next/**,**/generated/**",
    "--format",
    "typescript,tsx,javascript",
    "--silent",
    "apps",
    "packages",
  ],
  { stdio: "inherit" }
);
const clones = JSON.parse(
  readFileSync(join(output, "jscpd-report.json"), "utf8")
);
if (!clones.statistics.total.sources) {
  throw new Error("No clone sources");
}
console.log("Clone pairs", clones.duplicates.length);
