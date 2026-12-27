import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const playerRoot = resolve(import.meta.dirname, "..");
const repoRoot = resolve(playerRoot, "../..");
const config = ts.readConfigFile(
  resolve(playerRoot, "tsconfig.json"),
  ts.sys.readFile
);
const { options } = ts.parseJsonConfigFileContent(
  config.config,
  ts.sys,
  playerRoot
);
const resolutionCache = ts.createModuleResolutionCache(
  playerRoot,
  (file) => file,
  options
);
const sessionPage = resolve(
  playerRoot,
  "app/[token]/components/session-page.tsx"
);
const databaseEnv = resolve(repoRoot, "packages/database/keys.ts");
const generatedPrisma = resolve(repoRoot, "packages/database/generated");
const workspaceImport = /^@(?:repo)?\//;

function isTypeOnly(node: ts.ImportDeclaration | ts.ExportDeclaration) {
  if (ts.isExportDeclaration(node)) {
    return (
      node.isTypeOnly ||
      (node.exportClause &&
        ts.isNamedExports(node.exportClause) &&
        node.exportClause.elements.length > 0 &&
        node.exportClause.elements.every((element) => element.isTypeOnly))
    );
  }

  const clause = node.importClause;
  const bindings = clause?.namedBindings;
  return (
    clause?.isTypeOnly ||
    (clause &&
      !clause.name &&
      bindings &&
      ts.isNamedImports(bindings) &&
      bindings.elements.length > 0 &&
      bindings.elements.every((element) => element.isTypeOnly))
  );
}

function valueImports(source: ts.SourceFile): string[] {
  const imports: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const { moduleSpecifier } = node;
      if (
        moduleSpecifier &&
        ts.isStringLiteral(moduleSpecifier) &&
        !isTypeOnly(node)
      ) {
        imports.push(moduleSpecifier.text);
      }
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      const [specifier] = node.arguments;
      if (specifier && ts.isStringLiteralLike(specifier)) {
        imports.push(specifier.text);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return imports;
}

function serverValuePath(entry: string, entrySource?: string) {
  const visited = new Set<string>();

  function walk(file: string, chain: string[]): string[] | undefined {
    if (visited.has(file)) {
      return;
    }
    visited.add(file);

    const source = ts.createSourceFile(
      file,
      (file === entry ? entrySource : undefined) ?? readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest
    );
    const [first] = source.statements;
    if (
      first &&
      ts.isExpressionStatement(first) &&
      ts.isStringLiteral(first.expression) &&
      first.expression.text === "use server"
    ) {
      return;
    }

    for (const specifier of valueImports(source)) {
      if (specifier === "server-only" || specifier.startsWith("@prisma/")) {
        return [...chain, specifier];
      }
      const target = ts.resolveModuleName(
        specifier,
        file,
        options,
        ts.sys,
        resolutionCache
      ).resolvedModule?.resolvedFileName;
      if (!target) {
        if (
          !specifier.endsWith(".css") &&
          (specifier.startsWith(".") || workspaceImport.test(specifier))
        ) {
          throw new Error(`Could not resolve ${specifier} from ${file}`);
        }
        continue;
      }
      const repoPath = relative(repoRoot, target);
      const next = [...chain, repoPath];
      if (target === databaseEnv || target.startsWith(`${generatedPrisma}/`)) {
        return next;
      }
      if (!(repoPath.startsWith("../") || repoPath.includes("node_modules/"))) {
        const violation = walk(target, next);
        if (violation) {
          return violation;
        }
      }
    }
  }
  return walk(entry, [relative(repoRoot, entry)]);
}

describe("player client value imports", () => {
  it("keeps the session page graph browser-safe", () => {
    expect(serverValuePath(sessionPage)).toBeUndefined();
  });

  it("follows re-exports through the database root", () => {
    expect(
      serverValuePath(sessionPage, 'export { database } from "@repo/database";')
    ).toEqual([
      "apps/player/app/[token]/components/session-page.tsx",
      "packages/database/index.ts",
      "packages/database/client.ts",
      "server-only",
    ]);
  });

  it.each([
    ['export { env } from "@/env";', "packages/database/keys.ts"],
    ['import("@prisma/client");', "@prisma/client"],
  ])("rejects server values from %s", (source, target) => {
    expect(serverValuePath(sessionPage, source)?.at(-1)).toBe(target);
  });

  it("allows type-only imports from the database root", () => {
    expect(
      serverValuePath(
        sessionPage,
        'export type { Prisma } from "@repo/database";'
      )
    ).toBeUndefined();
  });
});
