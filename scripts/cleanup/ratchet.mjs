import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";

const sourcePattern = /\.[cm]?[jt]sx?$/;

export const sources = execFileSync(
  "git",
  [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "apps",
    "packages",
  ],
  { encoding: "utf8" }
)
  .split("\0")
  .filter((file) => sourcePattern.test(file) && existsSync(file));

function fingerprint(item, source) {
  const pos = source.getPositionOfLineAndCharacter(item.line - 1, 0);
  const start = source.text.indexOf(item.text, pos);
  let owner = "";
  let node = source;
  while (node) {
    if (
      node.name &&
      (ts.isFunctionLike(node) ||
        ts.isVariableDeclaration(node) ||
        ts.isClassDeclaration(node))
    ) {
      owner = node.name.getText(source);
    }
    if (ts.isCatchClause(node) && node.getStart(source) === start) {
      return [owner, node.parent.getText(source)];
    }
    node = ts.forEachChild(node, (child) =>
      child.pos <= start && child.end >= start + item.text.length
        ? child
        : undefined
    );
  }
  return [owner, item.text];
}

function checkAllowances(path, baseline) {
  const base = process.env.CLEANUP_BASE ?? "HEAD";
  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8" }).trim();
  const prior = git("ls-tree", base, "--", path)
    ? JSON.parse(git("show", `${base}:${path}`))
    : null;
  for (const [file, counts] of Object.entries(baseline)) {
    for (const [key, count] of Object.entries(counts)) {
      if (
        !Number.isSafeInteger(count) ||
        count < 1 ||
        (prior && count > (prior[file]?.[key] ?? 0))
      ) {
        throw new Error(
          `Invalid or increased allowance in ${path}: ${file} ${key}`
        );
      }
    }
  }
  if (!prior && process.env.CLEANUP_BASE) {
    const files = Object.keys(baseline);
    const changed = git("diff", "--name-only", base, "--", ...files);
    if (
      changed ||
      git("ls-tree", "-r", "--name-only", base, "--", ...files).split("\n")
        .length !== files.length
    ) {
      throw new Error(
        `Seed ${path} only from unchanged files in the base revision`
      );
    }
  }
}

export function ratchet(name, items) {
  const path = `scripts/cleanup/${name}.json`;
  const baseline = JSON.parse(readFileSync(path, "utf8"));
  checkAllowances(path, baseline);
  const parsed = new Map();
  for (const item of items) {
    if (!parsed.has(item.file)) {
      parsed.set(
        item.file,
        ts.createSourceFile(
          item.file,
          readFileSync(item.file, "utf8"),
          ts.ScriptTarget.Latest,
          true
        )
      );
    }
    const hash = createHash("sha256")
      .update(JSON.stringify(fingerprint(item, parsed.get(item.file))))
      .digest("hex")
      .slice(0, 16);
    const key = `${item.rule} ${hash}`;
    const counts = baseline[item.file];
    if (counts?.[key] > 0) {
      counts[key] -= 1;
    } else {
      console.error(`${item.file}:${item.line} ${key} ${item.message}`);
      process.exitCode = 1;
    }
  }
  for (const [file, counts] of Object.entries(baseline)) {
    for (const [key, count] of Object.entries(counts)) {
      if (count !== 0) {
        console.error(
          `Remove ${count} stale allowance(s) for ${file} ${key} from ${path}`
        );
        process.exitCode = 1;
      }
    }
  }
  console.log(
    Object.entries(Object.groupBy(items, (i) => i.rule)).map(([id, a]) => [
      id,
      a.length,
    ])
  );
}
