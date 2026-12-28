import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = new URL("../../", import.meta.url);
const consumers = {
  "apps/app": [
    "shared",
    "image-prepare",
    "image-validation",
    "pwa-icon-response",
  ],
  "apps/player": ["shared", "pwa-icon-response"],
  "packages/auth": ["shared"],
  "packages/database": ["shared"],
};

for (const [workspace, leaves] of Object.entries(consumers)) {
  test(`storage exports resolve from ${workspace}`, () => {
    const output = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        "console.log(JSON.stringify(process.argv.slice(1).map((id) => import.meta.resolve(id))))",
        ...leaves.map((leaf) => `@repo/storage/${leaf}`),
      ],
      { cwd: new URL(workspace, root), encoding: "utf8" }
    );

    assert.deepEqual(
      JSON.parse(output).map((url) => realpathSync(fileURLToPath(url))),
      leaves.map((leaf) =>
        realpathSync(new URL(`packages/storage/${leaf}.ts`, root))
      )
    );
  });
}
