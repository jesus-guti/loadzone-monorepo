import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import ts from "typescript";

const codeExtensions = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
];
const tooling =
  /(?:^|\/)(?:__tests__|e2e|test|scripts)\/|\.(?:test|spec|config|d)\.[^.]+$/;
const staffFeature = /^(apps\/app\/features\/[^/]+)\/(.+)$/;
const colocatedTest = /\.test\.[jt]sx?$/;
const packageName = /^(?:@[^/]+\/)?[^/]+/;
const databaseKeys = new Set(["DATABASE_URL", "DIRECT_DATABASE_URL"]);

type Import = {
  specifier: string;
  typeOnly: boolean;
  require?: boolean;
};

function isTypeOnly(node: ts.ImportDeclaration | ts.ExportDeclaration) {
  const clause = ts.isImportDeclaration(node)
    ? node.importClause
    : node.exportClause;
  if (ts.isExportDeclaration(node) && node.isTypeOnly) {
    return true;
  }
  if (
    clause &&
    ts.isImportClause(clause) &&
    (clause.isTypeOnly || clause.name)
  ) {
    return clause.isTypeOnly;
  }
  const bindings =
    clause && ts.isImportClause(clause) ? clause.namedBindings : clause;
  return Boolean(
    bindings &&
      (ts.isNamedImports(bindings) || ts.isNamedExports(bindings)) &&
      bindings.elements.length > 0 &&
      bindings.elements.every((element) => element.isTypeOnly)
  );
}

function readModule(file: string) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest
  );
  const imports: Import[] = [];
  let databaseEnv = false;

  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (
        node.moduleSpecifier &&
        ts.isStringLiteralLike(node.moduleSpecifier)
      ) {
        imports.push({
          specifier: node.moduleSpecifier.text,
          typeOnly: isTypeOnly(node),
        });
      }
    } else if (ts.isImportTypeNode(node)) {
      if (
        ts.isLiteralTypeNode(node.argument) &&
        ts.isStringLiteralLike(node.argument.literal)
      ) {
        imports.push({ specifier: node.argument.literal.text, typeOnly: true });
      }
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      const argument = node.moduleReference.expression;
      if (ts.isStringLiteralLike(argument)) {
        imports.push({
          specifier: argument.text,
          typeOnly: node.isTypeOnly,
          require: true,
        });
      }
    } else if (ts.isCallExpression(node)) {
      const require =
        ts.isIdentifier(node.expression) && node.expression.text === "require";
      const [argument] = node.arguments;
      if (
        (require || node.expression.kind === ts.SyntaxKind.ImportKeyword) &&
        argument &&
        ts.isStringLiteralLike(argument)
      ) {
        imports.push({ specifier: argument.text, typeOnly: false, require });
      }
    } else if (
      ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node)
    ) {
      const property = ts.isPropertyAccessExpression(node)
        ? node.name
        : node.argumentExpression;
      if (
        (ts.isPropertyAccessExpression(node) ||
          ts.isStringLiteralLike(property)) &&
        (ts.isIdentifier(property) || ts.isStringLiteralLike(property)) &&
        databaseKeys.has(property.text) &&
        node.expression.getText(source) === "process.env"
      ) {
        databaseEnv = true;
      }
    } else if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer?.getText(source) === "process.env"
    ) {
      databaseEnv ||= node.name.elements.some(({ propertyName, name }) =>
        databaseKeys.has((propertyName ?? name).getText(source))
      );
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
  const directives = new Set<string>();
  for (const statement of source.statements) {
    if (
      !(
        ts.isExpressionStatement(statement) &&
        ts.isStringLiteral(statement.expression)
      )
    ) {
      break;
    }
    directives.add(statement.expression.text);
  }
  return { imports, directives, databaseEnv };
}

type Graph = Map<string, Set<string>>;

function addEdge(graph: Graph, from: string, to: string) {
  const targets = graph.get(from) ?? new Set<string>();
  targets.add(to);
  graph.set(from, targets);
}

function findCycle(graph: Graph) {
  const visited = new Set<string>();
  const path = new Set<string>();

  function visit(file: string): string[] | undefined {
    if (path.has(file)) {
      const chain = [...path];
      return [...chain.slice(chain.indexOf(file)), file];
    }
    if (visited.has(file)) {
      return;
    }
    visited.add(file);
    path.add(file);
    for (const target of graph.get(file) ?? []) {
      const cycle = visit(target);
      if (cycle) {
        return cycle;
      }
    }
    path.delete(file);
  }

  for (const file of graph.keys()) {
    const cycle = visit(file);
    if (cycle) {
      return cycle.join(" -> ");
    }
  }
}

type Manifest = {
  name: string;
  exports?: unknown;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

type ExportRequest = { from: string; specifier: string; require?: boolean };

function resolveExports(requests: ExportRequest[]): (string | null)[] {
  if (requests.length === 0) {
    return [];
  }
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--experimental-import-meta-resolve",
        "--input-type=module",
        "--eval",
        `
      import { existsSync, readFileSync, realpathSync } from "node:fs";
      import { createRequire } from "node:module";
      import { fileURLToPath, pathToFileURL } from "node:url";
      const results = JSON.parse(readFileSync(0, "utf8")).map(({ from, specifier, require }) => {
        try {
          const path = require
            ? createRequire(from).resolve(specifier)
            : fileURLToPath(import.meta.resolve(specifier, pathToFileURL(from)));
          return existsSync(path) ? realpathSync(path) : null;
        } catch {
          return null;
        }
      });
      console.log(JSON.stringify(results));
    `,
      ],
      { input: JSON.stringify(requests), encoding: "utf8" }
    )
  );
}

export function importBoundaryViolations(directory: string) {
  const root = realpathSync(directory);
  const workspaces = globSync(
    ["apps/*/package.json", "packages/*/package.json"],
    { cwd: root }
  ).map((file) => {
    const path = dirname(file);
    const manifest: Manifest = JSON.parse(
      readFileSync(join(root, file), "utf8")
    );
    const declared = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.optionalDependencies,
      ...manifest.peerDependencies,
    };
    return { path, manifest, declared };
  });
  const workspaceByName = new Map(
    workspaces.map((item) => [item.manifest.name, item])
  );
  const workspaceByPath = new Map(workspaces.map((item) => [item.path, item]));
  const workspaceOf = (file: string) =>
    workspaceByPath.get(file.split("/").slice(0, 2).join("/"));
  const modules = new Map<string, ReturnType<typeof readModule>>();

  for (const { path } of workspaces) {
    const files = ts.sys.readDirectory(join(root, path), codeExtensions, [
      "**/node_modules/**",
      "**/.*",
      "**/.*/**",
      "**/generated/**",
      "**/dist/**",
    ]);
    for (const absolute of files) {
      const file = relative(root, absolute);
      if (
        !tooling.test(file) ||
        (staffFeature.test(file) && colocatedTest.test(file))
      ) {
        modules.set(file, readModule(absolute));
      }
    }
  }
  if (modules.size === 0) {
    throw new Error(`No workspace source found in ${root}`);
  }

  const violations: string[] = [];
  const files: Graph = new Map();
  const features: Graph = new Map();
  const values: Graph = new Map();
  const exportRequests: ExportRequest[] = [];
  const pendingEdges: ((targets: (string | null)[]) => void)[] = [];
  const options = {
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowJs: true,
  };
  const cache = ts.createModuleResolutionCache(root, (file) => file, options);

  function addImport(file: string, target: string, typeOnly: boolean) {
    const sourceFeature = staffFeature.exec(file)?.[1];
    const destination = staffFeature.exec(target);
    if (sourceFeature && destination && sourceFeature !== destination[1]) {
      if (destination[2].includes("/")) {
        violations.push(`${file} -> ${target}: import a public feature entry`);
      }
      if (!(tooling.test(file) || tooling.test(target))) {
        addEdge(features, sourceFeature, destination[1]);
      }
    }
    if (!(tooling.test(file) || tooling.test(target))) {
      if (modules.has(target)) {
        addEdge(files, file, target);
      }
      if (!typeOnly) {
        addEdge(values, file, target);
      }
    }
  }

  for (const [file, { imports }] of modules) {
    const owner = workspaceOf(file);
    if (!owner) {
      throw new Error(`Missing workspace for ${file}`);
    }
    for (const edge of imports) {
      const { specifier, typeOnly } = edge;
      const from = join(root, file);
      const label = `${file} -> ${specifier}`;
      const pkg = workspaceByName.get(packageName.exec(specifier)?.[0] ?? "");
      const local =
        specifier.startsWith(".") ||
        specifier.startsWith("@/") ||
        isAbsolute(specifier);
      if (!(pkg || local)) {
        if (specifier.startsWith("@repo/")) {
          violations.push(`${label}: unknown workspace package`);
        }
        continue;
      }

      if (
        pkg &&
        owner !== pkg &&
        !Object.hasOwn(owner.declared, pkg.manifest.name)
      ) {
        violations.push(
          `${label}: declare ${pkg.manifest.name} in ${owner.path}/package.json`
        );
        continue;
      }

      const hasExports = pkg && Object.hasOwn(pkg.manifest, "exports");
      const selfAlias = pkg === owner && !hasExports;
      let path = specifier;
      if (specifier.startsWith("@/")) {
        path = join(root, owner.path, specifier.slice(2));
      } else if (selfAlias) {
        path = join(
          root,
          owner.path,
          specifier.slice(owner.manifest.name.length)
        );
      }
      const lookup = local ? resolve(dirname(from), path) : path;
      if (local && workspaceOf(relative(root, lookup)) !== owner) {
        violations.push(`${label}: relative workspace escape`);
        continue;
      }

      if (hasExports && !typeOnly) {
        const index =
          exportRequests.push({ from, specifier, require: edge.require }) - 1;
        pendingEdges.push((targets) => {
          const resolved = targets[index];
          if (!resolved || workspaceOf(relative(root, resolved)) !== pkg) {
            violations.push(`${label}: use an exported workspace package path`);
          } else {
            addImport(file, relative(root, resolved), typeOnly);
          }
        });
        continue;
      }

      const target =
        ts.resolveModuleName(path, from, options, ts.sys, cache).resolvedModule
          ?.resolvedFileName ??
        (local && existsSync(lookup) ? lookup : undefined);
      if (!target || (pkg && workspaceOf(relative(root, target)) !== pkg)) {
        violations.push(
          `${label}: ${pkg ? "use an exported workspace package path" : "unresolved local import"}`
        );
        continue;
      }
      const targetFile = relative(root, target);
      if (local && workspaceOf(targetFile) !== owner) {
        violations.push(`${label}: relative workspace escape`);
        continue;
      }
      addImport(file, targetFile, typeOnly);
    }
  }

  const exports = resolveExports(exportRequests);
  for (const connect of pendingEdges) {
    connect(exports);
  }
  const fileCycle = findCycle(files);
  const featureCycle = findCycle(features);
  if (fileCycle) {
    violations.push(`File cycle: ${fileCycle}`);
  }
  if (featureCycle) {
    violations.push(`Feature cycle: ${featureCycle}`);
  }

  function serverPath(
    file: string,
    visited: Set<string>
  ): string[] | undefined {
    if (visited.has(file)) {
      return;
    }
    visited.add(file);
    if (
      file === "packages/database/client.ts" ||
      file === "packages/database/keys.ts" ||
      file.startsWith("packages/database/generated/")
    ) {
      return [file];
    }
    const module = modules.get(file);
    if (!module || module.directives.has("use server")) {
      return;
    }
    if (module.databaseEnv) {
      return [file];
    }
    const serverImport = module.imports.find(
      ({ specifier, typeOnly }) =>
        !typeOnly &&
        (specifier === "server-only" || specifier.startsWith("@prisma/"))
    );
    if (serverImport) {
      return [file, serverImport.specifier];
    }
    for (const target of values.get(file) ?? []) {
      const next = serverPath(target, visited);
      if (next) {
        return [file, ...next];
      }
    }
  }

  for (const [file, { directives }] of modules) {
    if (directives.has("use client") && !tooling.test(file)) {
      const path = serverPath(file, new Set());
      if (path) {
        violations.push(`Client value path: ${path.join(" -> ")}`);
      }
    }
  }
  return violations.sort();
}
