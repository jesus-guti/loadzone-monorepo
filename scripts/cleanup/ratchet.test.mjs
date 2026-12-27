import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const file = "apps/example.ts";
const baseline = "scripts/cleanup/deep.json";
const key = "test-rule 93c703c735fe4e07";
const ratchet = new URL("./ratchet.mjs", import.meta.url);

function run({ prior, count, lines, base }) {
  const cwd = mkdtempSync(join(tmpdir(), "cleanup-ratchet-"));
  after(() => rmSync(cwd, { force: true, recursive: true }));

  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  git("init", "--quiet");
  mkdirSync(join(cwd, "apps"));
  mkdirSync(join(cwd, "scripts/cleanup"), { recursive: true });
  const writeBaseline = (allowance) =>
    writeFileSync(
      join(cwd, baseline),
      JSON.stringify({ [file]: { [key]: allowance } })
    );
  const source = "bad();";
  writeFileSync(join(cwd, file), `${source}\n`);
  if (prior !== undefined) {
    writeBaseline(prior);
  }
  git("add", ".");
  const tree = git("write-tree").trim();

  writeBaseline(count);
  writeFileSync(join(cwd, file), `${source}\n`.repeat(lines));
  const items = Array.from({ length: lines }, (_, index) => ({
    file,
    line: index + 1,
    rule: "test-rule",
    text: source,
  }));
  return spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `import { ratchet } from ${JSON.stringify(ratchet)};
      ratchet("deep", ${JSON.stringify(items)});`,
    ],
    {
      cwd,
      encoding: "utf8",
      env: { ...process.env, CLEANUP_BASE: base ?? tree },
    }
  );
}

test("rejects increased allowances", () => {
  const result = run({ prior: 1, count: 2, lines: 2 });
  assert.equal(result.status, 1, result.stderr);
  assert.ok(
    result.stderr.includes("Invalid or increased allowance"),
    result.stderr
  );
});

test("rejects stale allowances", () => {
  const result = run({ prior: 2, count: 2, lines: 1 });
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stderr.includes("Remove 1 stale allowance"), result.stderr);
});

test("accepts a first allowance list when its findings match", () => {
  const result = run({ count: 1, lines: 1 });
  assert.equal(result.status, 0, result.stderr);
});

test("rejects an invalid base when adding a first allowance list", () => {
  const result = run({ count: 1, lines: 1, base: "missing-ref" });
  assert.equal(result.status, 1, result.stderr);
  assert.ok(result.stderr.includes("missing-ref"), result.stderr);
});
