// @vitest-environment node

import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import { expect, test } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const markdownExtension = /\.(?:md|mdx|mdc)$/i;
const frontMatter = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;
const urlSuffix = /[?#]/;
const nonRelativeUrl = /^(?:\/|[a-z][a-z\d+.-]*:)/i;

test("relative documentation links point to tracked files", () => {
  const tracked = new Set(
    execFileSync("git", ["ls-files", "-z"], {
      cwd: root,
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean)
  );
  const brokenLinks: string[] = [];

  for (const file of tracked) {
    const isDocumentation =
      (file.startsWith("docs/") && !file.startsWith("docs/cleanup/")) ||
      file.startsWith(".cursor/rules/");
    if (!(isDocumentation && markdownExtension.test(file))) {
      continue;
    }

    const source = readFileSync(join(root, file), "utf8");
    const markdown = file.endsWith(".mdc")
      ? source.replace(frontMatter, "")
      : source;
    marked.walkTokens(marked.lexer(markdown), (token) => {
      if (!(token.type === "link" || token.type === "image")) {
        return;
      }

      const [pathname] = token.href.split(urlSuffix, 1);
      if (!pathname || nonRelativeUrl.test(pathname)) {
        return;
      }

      const target = resolve(root, dirname(file), decodeURIComponent(pathname));
      if (
        !(
          tracked.has(relative(root, target)) &&
          statSync(target, { throwIfNoEntry: false })?.isFile()
        )
      ) {
        brokenLinks.push(`${file} → ${token.href}`);
      }
    });
  }

  expect(
    brokenLinks,
    "Link to a tracked decision or remove the obsolete pointer."
  ).toEqual([]);
});
