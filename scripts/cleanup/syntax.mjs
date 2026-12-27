import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { sources } from "./ratchet.mjs";

const sourcePattern =
  /(?:^|\/)(?:__tests__|e2e|test|scripts|prototype)\/|\.(?:test|spec|config|d)\.[^.]+$/;
const routePattern =
  /^apps\/[^/]+\/(?:src\/)?app\/(?:.*\/)?route\.[cm]?[jt]sx?$/;
const serverDirective = /^(?:"use server"|'use server')$/;

function isServerBoundary(file) {
  if (routePattern.test(file)) {
    return true;
  }
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest
  );
  for (const statement of source.statements) {
    if (
      !(
        ts.isExpressionStatement(statement) &&
        ts.isStringLiteral(statement.expression)
      )
    ) {
      return false;
    }
    if (serverDirective.test(statement.expression.getText(source))) {
      return true;
    }
  }
  return false;
}

const emptyBlock = {
  kind: "statement_block",
  not: { has: { not: { any: [{ kind: "comment" }, { regex: "^[{}]$" }] } } },
};
const rules = {
  F04: { pattern: "formData.get($X) || undefined" },
  F09: {
    any: [
      { kind: "catch_clause", has: emptyBlock },
      {
        pattern: "$P.catch($CB)",
        has: {
          kind: "arguments",
          has: {
            any: [{ kind: "arrow_function" }, { kind: "function_expression" }],
            has: {
              field: "body",
              any: [
                emptyBlock,
                { kind: "null" },
                { pattern: "{ return null; }", kind: "statement_block" },
              ],
            },
          },
        },
      },
    ],
  },
  F11: {
    any: [
      { pattern: "$X as unknown as $T" },
      { pattern: "($X as unknown) as $T" },
    ],
  },
  F12: {
    kind: "expression_statement",
    has: {
      any: [
        { pattern: "setTimeout($$$)" },
        { pattern: "window.setTimeout($$$)" },
      ],
    },
  },
  G03: { pattern: "$E instanceof Error ? $E.message : $F" },
  "tool-scope": {
    kind: "pair",
    has: {
      field: "key",
      regex: "^['\"]?(teamId|clubId|seasonId|playerId)['\"]?$",
    },
    inside: {
      stopBy: "end",
      kind: "pair",
      has: { field: "key", regex: "^['\"]?inputSchema['\"]?$" },
      inside: { stopBy: "end", pattern: "tool($$$)" },
    },
  },
  "prisma-column": {
    kind: "computed_property_name",
    inside: {
      stopBy: "end",
      kind: "pair",
      has: { field: "key", regex: "^['\"]?(data|where|create|update)['\"]?$" },
      inside: {
        stopBy: "end",
        pattern: "$CLIENT.$MODEL.$METHOD($$$)",
      },
    },
  },
};
const constraints = {
  "prisma-column": {
    METHOD: {
      regex:
        "^(create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany)$",
    },
  },
};
const messages = {
  "tool-scope":
    "Bind team and season to the staff session and look up player references within that team.",
  "prisma-column":
    "Validate the field against a fixed list and name Prisma columns explicitly.",
  F04: "Distinguish missing, cleared and supplied fields. For nullable updates write null on clear, omit only a missing key and preserve numeric zero.",
  F09: "Await or return this promise, or handle rejection explicitly. Restore pending state in finally and retain the user's input for retry.",
  F11: "Use an inferred Prisma selection or a validated value. Narrow unknown at the boundary and remove the assertion, including any intermediate cast.",
  F12: "Derive render state or reset it on the owning key. Synchronize external work in an effect with complete dependencies and cancel pending timers.",
  G03: 'Never return a caught error\'s message. Throw UserFacingError("texto en español") for expected failures, return its message only after instanceof UserFacingError, report everything else and return a fixed Spanish sentence.',
};
const config = ["TypeScript", "Tsx", "JavaScript"]
  .flatMap((language) =>
    Object.entries(rules)
      .filter(([id]) => language !== "JavaScript" || id !== "F11")
      .map(([id, rule]) =>
        JSON.stringify({
          id: `${id}-${language}`,
          language,
          rule,
          constraints: constraints[id],
          message: messages[id],
          severity: "error",
        })
      )
  )
  .join("\n---\n");
const paths = sources.filter((file) => !sourcePattern.test(file));
if (!paths.length) {
  throw new Error("No product sources");
}
const suppression = /(?:\/\/|\/\*|^\s*\*)\s*ast-grep-ignore\b/m;
for (const file of paths) {
  if (suppression.test(readFileSync(file, "utf8"))) {
    console.error(
      `${file}: Remove the ast-grep-ignore directive and fix the finding.`
    );
    process.exitCode = 1;
  }
}
const scan = spawnSync(
  "ast-grep",
  ["scan", "--inline-rules", config, "--json=compact", ...paths],
  { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }
);
if (scan.error || ![0, 1].includes(scan.status)) {
  throw scan.error ?? new Error(scan.stderr || "ast-grep scan failed");
}
const matches = JSON.parse(scan.stdout);
if (!Array.isArray(matches) || (scan.status === 1 && matches.length === 0)) {
  throw new Error("Incomplete ast-grep scan");
}
for (const { file, ruleId, range, message } of matches) {
  const id = ruleId.slice(0, ruleId.lastIndexOf("-"));
  if (id === "G03" && !isServerBoundary(file)) {
    continue;
  }
  console.error(`${file}:${range.start.line + 1} ${id} ${message}`);
  process.exitCode = 1;
}
