import { execFileSync } from "node:child_process";
import { ratchet, sources } from "./ratchet.mjs";

const sourcePattern =
  /(?:^|\/)(?:__tests__|e2e|test|scripts|prototype)\/|\.(?:test|spec|config|d)\.[^.]+$/;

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
};
const messages = {
  F04: "Distinguish missing, cleared and supplied fields. For nullable updates write null on clear, omit only a missing key and preserve numeric zero.",
  F09: "Await or return this promise, or handle rejection explicitly. Restore pending state in finally and retain the user's input for retry.",
  F11: "Use an inferred Prisma selection or a validated value. Narrow unknown at the boundary and remove the assertion, including any intermediate cast.",
  F12: "Derive render state or reset it on the owning key. Synchronize external work in an effect with complete dependencies and cancel pending timers.",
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
          message: messages[id],
          severity: "warning",
        })
      )
  )
  .join("\n---\n");
const paths = sources.filter((file) => !sourcePattern.test(file));
if (!paths.length) {
  throw new Error("No product sources");
}
const matches = JSON.parse(
  execFileSync(
    "ast-grep",
    ["scan", "--inline-rules", config, "--json=compact", ...paths],
    { maxBuffer: 32 * 1024 * 1024 }
  )
);
ratchet(
  "syntax",
  matches.map(({ file, ruleId, range, text, message }) => ({
    file,
    rule: ruleId.split("-")[0],
    line: range.start.line + 1,
    text,
    message,
  }))
);
