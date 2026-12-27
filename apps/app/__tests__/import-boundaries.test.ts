// @vitest-environment node

import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { importBoundaryViolations } from "./import-graph";

function checkFixture(sources: Record<string, string>, declared = true) {
  const root = mkdtempSync(join(tmpdir(), "loadzone-import-graph-"));
  onTestFinished(() => rmSync(root, { force: true, recursive: true }));

  const files = {
    "apps/app/package.json": JSON.stringify({
      name: "app",
      dependencies: declared ? { "@repo/database": "workspace:*" } : {},
    }),
    "packages/database/package.json": JSON.stringify({
      name: "@repo/database",
      exports: {
        ".": "./index.ts",
        "./safe": "./safe.ts",
        "./shape": { types: "./safe.ts" },
      },
    }),
    "packages/database/index.ts": 'export { database } from "./client";',
    "packages/database/client.ts": "export const database = {};",
    "packages/database/safe.ts":
      "export const safe = 42; export type Shape = number;",
    "packages/database/private.ts": "export type Private = string;",
    "packages/database/keys.ts": "export const keys = {};",
    ...sources,
  };
  for (const [file, contents] of Object.entries(files)) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
  mkdirSync(join(root, "apps/app/node_modules/@repo"), { recursive: true });
  symlinkSync(
    join(root, "packages/database"),
    join(root, "apps/app/node_modules/@repo/database"),
    "junction"
  );
  return importBoundaryViolations(root);
}

it("keeps product imports inside workspace, feature and client boundaries", () => {
  expect(
    importBoundaryViolations(resolve(import.meta.dirname, "../../.."))
  ).toEqual([]);
});

it("requires a manifest dependency even when a workspace package is linked", () => {
  expect(
    checkFixture(
      {
        "apps/app/entry.ts": 'import "@repo/database/safe";',
      },
      false
    )
  ).toEqual([
    "apps/app/entry.ts -> @repo/database/safe: declare @repo/database in apps/app/package.json",
  ]);
});

it("requires exports for type and value imports and rejects a types-only export at runtime", () => {
  expect(
    checkFixture({
      "apps/app/public.ts":
        'import { safe } from "@repo/database/shape"; export { safe };',
      "apps/app/value.ts": 'import "@repo/database/private";',
      "apps/app/type.ts": 'type T = import("@repo/database/private").Private;',
    })
  ).toEqual([
    "apps/app/public.ts -> @repo/database/shape: use an exported workspace package path",
    "apps/app/type.ts -> @repo/database/private: use an exported workspace package path",
    "apps/app/value.ts -> @repo/database/private: use an exported workspace package path",
  ]);
});

it("rejects workspace escapes even to public files", () => {
  expect(
    checkFixture({
      "apps/app/entry.ts": 'import("../../packages/database/safe");',
    })
  ).toEqual([
    "apps/app/entry.ts -> ../../packages/database/safe: relative workspace escape",
  ]);
});

it("rejects file cycles through type edges", () => {
  expect(
    checkFixture({
      "apps/app/a.ts": 'export type { B } from "./b"; export type A = boolean;',
      "apps/app/b.ts": 'export type B = import("./a").A;',
    })
  ).toEqual(["File cycle: apps/app/a.ts -> apps/app/b.ts -> apps/app/a.ts"]);
});

it("rejects feature cycles between otherwise acyclic files", () => {
  expect(
    checkFixture({
      "apps/app/features/a/entry.ts": 'export { b } from "../b/public";',
      "apps/app/features/a/public.ts": "export const a = 1;",
      "apps/app/features/b/entry.ts":
        'export { a } from "@/features/a/public";',
      "apps/app/features/b/public.ts": "export const b = 2;",
    })
  ).toEqual([
    "Feature cycle: apps/app/features/a -> apps/app/features/b -> apps/app/features/a",
  ]);
});

it("requires sibling features to import a public entry", () => {
  expect(
    checkFixture({
      "apps/app/features/carga/screen.ts":
        'import "@/features/wellness/components/scale";',
      "apps/app/features/wellness/components/scale.ts": "export {};",
    })
  ).toEqual([
    "apps/app/features/carga/screen.ts -> apps/app/features/wellness/components/scale.ts: import a public feature entry",
  ]);
});

it("follows client value imports through re-exports, dynamic imports and require", () => {
  expect(
    checkFixture({
      "apps/app/prisma.ts": '"use client"; import "./barrel";',
      "apps/app/barrel.ts": 'export { database } from "@repo/database";',
      "apps/app/env-client.ts": '"use client"; import("./env");',
      "apps/app/env.ts": 'export const url = process.env["DATABASE_URL"];',
      "apps/app/direct-env.ts":
        '"use client"; export const { DIRECT_DATABASE_URL } = process.env;',
      "apps/app/module-client.ts": '"use client"; import "./server";',
      "apps/app/server.ts": 'require("server-only");',
      "apps/app/prisma-client.ts": '"use client"; import("@prisma/client");',
      "packages/database/env-client.ts": '"use client"; import "./keys";',
    })
  ).toEqual([
    "Client value path: apps/app/direct-env.ts",
    "Client value path: apps/app/env-client.ts -> apps/app/env.ts",
    "Client value path: apps/app/module-client.ts -> apps/app/server.ts -> server-only",
    "Client value path: apps/app/prisma-client.ts -> @prisma/client",
    "Client value path: apps/app/prisma.ts -> apps/app/barrel.ts -> packages/database/index.ts -> packages/database/client.ts",
    "Client value path: packages/database/env-client.ts -> packages/database/keys.ts",
  ]);
});

it("allows exported safe leaves, pure type imports and module-level server actions in client code", () => {
  expect(
    checkFixture({
      "apps/app/client.ts": `
      "use strict";
      "use client";
      import { save } from "./actions";
      import { safe } from "@repo/database/safe";
      import { type Db } from "./server";
      export { type Shape } from "@repo/database/shape";
      export type ClientDb = import("./server").Db;
      export { save, safe };
    `,
      "apps/app/actions.ts": `
      "use strict";
      "use server";
      import { database } from "@repo/database";
      export async function save() { return database; }
    `,
      "apps/app/server.ts": 'import "server-only"; export type Db = unknown;',
    })
  ).toEqual([]);
});
