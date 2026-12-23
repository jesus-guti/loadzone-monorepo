import { relative } from "node:path";
import { ESLint } from "eslint";
import hooks from "eslint-plugin-react-hooks";
import ts from "typescript-eslint";
import { ratchet, sources } from "./ratchet.mjs";

const sourcePattern = /\.tsx?$/;

const eslint = new ESLint({
  overrideConfigFile: true,
  allowInlineConfig: false,
  overrideConfig: [
    {
      files: ["**/*.{ts,tsx}"],
      languageOptions: {
        parser: ts.parser,
        parserOptions: { projectService: true },
      },
      plugins: { "@typescript-eslint": ts.plugin, "react-hooks": hooks },
      rules: {
        "@typescript-eslint/no-floating-promises": [
          "error",
          { ignoreVoid: false, checkThenables: true },
        ],
        "@typescript-eslint/no-unsafe-type-assertion": "error",
        "react-hooks/set-state-in-effect": "error",
        "react-hooks/exhaustive-deps": "error",
      },
    },
  ],
});
const files = sources.filter((file) => sourcePattern.test(file));
const results = await eslint.lintFiles(files);
if (!files.length || results.length !== files.length) {
  throw new Error("Incomplete ESLint scan");
}
const findings = [];
for (const result of results) {
  const file = relative(".", result.filePath);
  for (const {
    ruleId: rule,
    message,
    line,
    column,
    endLine,
    endColumn,
    fatal,
  } of result.messages) {
    if (fatal || !rule) {
      throw new Error(`${file} ${message}`);
    }
    const lines = result.source.split("\n").slice(line - 1, endLine);
    lines[lines.length - 1] = lines.at(-1).slice(0, endColumn - 1);
    lines[0] = lines[0].slice(column - 1);
    findings.push({ file, rule, line, message, text: lines.join("\n") });
  }
}
ratchet("deep", findings);
