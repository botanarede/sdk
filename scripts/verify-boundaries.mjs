import { readdir, readFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const ENTRY_PATHS = {
  root: "src/core/index.ts",
  contracts: "src/contracts/index.ts",
  behaviors: "src/behaviors/index.ts",
  interactions: "src/interactions/index.ts",
  motion: "src/motion/index.ts",
  deploy: "src/deploy/index.ts",
  design: "src/design/index.ts",
  agentTools: "src/agent-tools/index.ts",
  text: "src/text/entry.ts",
  react: "src/react/index.ts",
  theme: "src/theme/index.ts",
  components: "src/react/components/index.ts",
  operations: "src/operations/index.ts",
  cli: "src/cli/index.ts",
  render: "src/render/index.ts",
  reactRender: "src/react/render/index.ts",
  dock: "src/dock/index.ts",
  forms: "src/forms/index.ts",
  connectors: "src/connectors/index.ts",
  attestation: "src/attestation/index.ts",
  attestationAppCheck: "src/attestation/app-check/index.ts",
};

/** SDK subpath -> entry name. */
const SDK_SUBPATHS = {
  "@botanarede/sdk": "root",
  "@botanarede/sdk/contracts": "contracts",
  "@botanarede/sdk/behaviors": "behaviors",
  "@botanarede/sdk/interactions": "interactions",
  "@botanarede/sdk/motion": "motion",
  "@botanarede/sdk/deploy": "deploy",
  "@botanarede/sdk/design": "design",
  "@botanarede/sdk/agent-tools": "agentTools",
  "@botanarede/sdk/text": "text",
  "@botanarede/sdk/react": "react",
  "@botanarede/sdk/theme": "theme",
  "@botanarede/sdk/react/components": "components",
  "@botanarede/sdk/operations": "operations",
  "@botanarede/sdk/render": "render",
  "@botanarede/sdk/react/render": "reactRender",
  // Built from the React render entry (React pair inlined) and its generated engine assets; server use only.
  "@botanarede/sdk/react/render/engine": "reactRender",
  "@botanarede/sdk/react/render/engine-assets": "reactRender",
  "@botanarede/sdk/dock": "dock",
  "@botanarede/sdk/forms": "forms",
  "@botanarede/sdk/connectors": "connectors",
  "@botanarede/sdk/attestation": "attestation",
  "@botanarede/sdk/attestation/app-check": "attestationAppCheck",
};

/** Any `@botanarede/*` package other than `@botanarede/sdk` is private: SDK source never imports it. */
const PRIVATE_PACKAGE = /^@botanarede\/(?!sdk(?:\/|$))[^/]+(?:\/|$)/;

const SOURCE_EXTENSIONS = /\.(?:[cm]?[jt]sx?)$/;

/** Files excluded from boundary checking (runtime CLI bins that reference dist paths) */
const EXCLUDED_PATHS = ["src/cli/bin/"];

/**
 * Framework adapters. A framework module may be imported only by a file inside one of its adapter's
 * directories; framework-neutral code never imports an adapter directory; an adapter never imports another
 * adapter's directory. Adding an adapter is one row plus its directory.
 */
export const FRAMEWORK_ADAPTERS = [
  {
    name: "react",
    directories: ["src/react/"],
    modules: [/^react(?:\/.*)?$/, /^react-dom(?:\/.*)?$/, /^react-markdown$/],
  },
  { name: "vue", directories: [], modules: [/^vue(?:\/.*)?$/, /^@vue\/.+$/] },
  { name: "angular", directories: [], modules: [/^@angular\/.+$/] },
];

async function listSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) return listSourceFiles(path);
      return entry.isFile() && SOURCE_EXTENSIONS.test(entry.name) && !entry.name.endsWith(".d.ts") ? [path] : [];
    }),
  );
  return files.flat().sort();
}

function loadCompilerOptions(projectRoot) {
  const configPath = ts.findConfigFile(projectRoot, ts.sys.fileExists, "tsconfig.json");
  if (!configPath) return {};

  const loaded = ts.readConfigFile(configPath, ts.sys.readFile);
  if (loaded.error) {
    throw new Error(ts.flattenDiagnosticMessageText(loaded.error.messageText, "\n"));
  }

  return ts.parseJsonConfigFileContent(loaded.config, ts.sys, dirname(configPath)).options;
}

function collectSpecifiers(sourceText, fileName) {
  const sourceFile = ts.createSourceFile(
    fileName,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const specifiers = [];

  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      node.moduleReference.expression &&
      ts.isStringLiteralLike(node.moduleReference.expression)
    ) {
      specifiers.push(node.moduleReference.expression.text);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require")) &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      specifiers.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return [...new Set(specifiers)].sort();
}

function packageEntry(specifier, projectRoot) {
  const name = SDK_SUBPATHS[specifier];
  return name ? resolve(projectRoot, ENTRY_PATHS[name]) : undefined;
}

function isInside(directory, path) {
  const pathFromDirectory = relative(directory, path);
  return pathFromDirectory === "" || (!pathFromDirectory.startsWith(`..${sep}`) && pathFromDirectory !== "..");
}

function displayPath(path, projectRoot) {
  return relative(projectRoot, path).split(sep).join("/");
}

function isFirebaseModule(specifier) {
  return specifier === "firebase" || specifier.startsWith("firebase/");
}

function adapterOfModule(specifier) {
  return FRAMEWORK_ADAPTERS.find((adapter) => adapter.modules.some((pattern) => pattern.test(specifier)));
}

function adapterOfFile(displayPath) {
  return FRAMEWORK_ADAPTERS.find((adapter) =>
    adapter.directories.some((directory) => displayPath.startsWith(directory)),
  );
}

function findExternalImportPath(graph, start, externalImports) {
  const queue = [[start]];
  const visited = new Set([start]);

  while (queue.length > 0) {
    const chain = queue.shift();
    const current = chain.at(-1);
    const specifier = externalImports.get(current)?.[0];
    if (specifier) return { chain, specifier };

    for (const edge of graph.get(current) ?? []) {
      if (!visited.has(edge.target)) {
        visited.add(edge.target);
        queue.push([...chain, edge.target]);
      }
    }
  }

  return undefined;
}

function findPath(graph, start, forbidden) {
  const queue = [[start]];
  const visited = new Set([start]);

  while (queue.length > 0) {
    const chain = queue.shift();
    const current = chain.at(-1);
    if (current !== start && forbidden(current)) return chain;

    for (const edge of graph.get(current) ?? []) {
      if (!visited.has(edge.target)) {
        visited.add(edge.target);
        queue.push([...chain, edge.target]);
      }
    }
  }

  return undefined;
}

function findCycles(graph) {
  const cycles = [];
  const visited = new Set();
  const active = new Map();
  const stack = [];

  function visit(file) {
    if (active.has(file)) {
      cycles.push([...stack.slice(active.get(file)), file]);
      return;
    }
    if (visited.has(file)) return;

    active.set(file, stack.length);
    stack.push(file);
    for (const edge of graph.get(file) ?? []) visit(edge.target);
    stack.pop();
    active.delete(file);
    visited.add(file);
  }

  for (const file of [...graph.keys()].sort()) visit(file);
  return cycles;
}

export async function verifyBoundaries(projectRoot = process.cwd()) {
  const absoluteRoot = resolve(projectRoot);
  const sourceRoot = resolve(absoluteRoot, "src");
  const allFiles = await listSourceFiles(sourceRoot);
  // Exclude runtime CLI bins that reference dist paths (not library sources)
  const files = allFiles.filter(
    (file) => !EXCLUDED_PATHS.some((excluded) => displayPath(file, absoluteRoot).startsWith(excluded)),
  );
  const sourceFiles = new Set(files);
  const compilerOptions = loadCompilerOptions(absoluteRoot);
  const graph = new Map(files.map((file) => [file, []]));
  const externalFirebaseImports = new Map(files.map((file) => [file, []]));
  const errors = [];

  for (const file of files) {
    const sourceText = await readFile(file, "utf8");
    const fileAdapter = adapterOfFile(displayPath(file, absoluteRoot));
    for (const specifier of collectSpecifiers(sourceText, file)) {
      const moduleAdapter = adapterOfModule(specifier);
      if (moduleAdapter && moduleAdapter !== fileAdapter) {
        errors.push(
          `Framework module ${JSON.stringify(specifier)} imported outside the ${moduleAdapter.name} adapter: ${displayPath(file, absoluteRoot)}`,
        );
      }
      if (isFirebaseModule(specifier)) externalFirebaseImports.get(file).push(specifier);
      if (PRIVATE_PACKAGE.test(specifier)) {
        errors.push(`SDK source imports a private package: ${displayPath(file, absoluteRoot)} -> ${specifier}`);
      }

      const resolvedPackageEntry = packageEntry(specifier, absoluteRoot);
      const resolvedModule = ts.resolveModuleName(specifier, file, compilerOptions, ts.sys).resolvedModule;
      const target = resolvedPackageEntry ?? (resolvedModule ? resolve(resolvedModule.resolvedFileName) : undefined);

      if (target && sourceFiles.has(target)) {
        graph.get(file).push({ specifier, target });
      } else if (
        !target &&
        (specifier.startsWith(".") || specifier.startsWith("@core/") || specifier.startsWith("@schema/"))
      ) {
        errors.push(`Unresolved local import from ${displayPath(file, absoluteRoot)}: ${specifier}`);
      }
    }
    graph.get(file).sort((left, right) => left.target.localeCompare(right.target));
  }

  for (const [file, edges] of graph) {
    const fromAdapter = adapterOfFile(displayPath(file, absoluteRoot));
    for (const { target } of edges) {
      const targetAdapter = adapterOfFile(displayPath(target, absoluteRoot));
      if (targetAdapter && targetAdapter !== fromAdapter) {
        const from = displayPath(file, absoluteRoot);
        const to = displayPath(target, absoluteRoot);
        errors.push(
          `${fromAdapter ? `${fromAdapter.name} adapter` : "Framework-neutral file"} imports the ${targetAdapter.name} adapter: ${from} -> ${to}`,
        );
      }
    }
  }

  const entryFiles = Object.fromEntries(
    Object.entries(ENTRY_PATHS).map(([name, path]) => [name, resolve(absoluteRoot, path)]),
  );
  const entryDirectories = Object.fromEntries(Object.entries(entryFiles).map(([name, path]) => [name, dirname(path)]));
  // Entry directories may nest (src/react/components inside src/react): a file belongs to the deepest one.
  const deepestFirst = Object.entries(entryDirectories).sort(([, left], [, right]) => right.length - left.length);
  const entryOf = (file) => deepestFirst.find(([, directory]) => isInside(directory, file))?.[0];
  // Contracts are a leaf every entry may import (checked separately below).
  // The React render engine composes root, react, theme, components and the neutral release helpers (`render`);
  // no other entry reaches the engine or the helpers.
  // Deploy is a leaf that may import only contracts; no other entry may import deploy.
  const rules = [
    ["root", ["react", "theme", "components", "operations", "cli", "render", "reactRender", "design"]],
    ["contracts", ["root", "react", "theme", "components", "operations", "cli", "render", "reactRender", "design"]],
    ["react", ["theme", "components", "operations", "cli", "render", "reactRender", "design"]],
    ["theme", ["root", "contracts", "react", "components", "operations", "cli", "render", "reactRender", "design"]],
    ["components", ["react", "theme", "operations", "cli", "render", "reactRender", "design"]],
    ["operations", ["react", "theme", "components", "cli", "render", "reactRender", "design"]],
    ["cli", ["react", "theme", "components", "render", "reactRender", "design"]],
    ["render", ["operations", "cli", "reactRender", "design"]],
    ["reactRender", ["operations", "cli", "deploy", "design"]],
    // Deploy isolation: no other entry may import deploy.
    ["root", ["deploy"]],
    ["contracts", ["deploy"]],
    ["react", ["deploy"]],
    ["theme", ["deploy"]],
    ["components", ["deploy"]],
    ["operations", ["deploy"]],
    ["cli", ["deploy"]],
    ["render", ["deploy"]],
    // Design is a leaf: no other entry may import it.
    ["root", ["design"]],
    ["contracts", ["design"]],
    ["react", ["design"]],
    ["theme", ["design"]],
    ["components", ["design"]],
    ["operations", ["design"]],
    ["cli", ["design"]],
    ["render", ["design"]],
    ["reactRender", ["design"]],
    ["behaviors", ["design"]],
    ["interactions", ["design"]],
    ["motion", ["design"]],
    ["dock", ["design"]],
    ["forms", ["design"]],
    ["connectors", ["design"]],
    // Deploy is a leaf that may import only contracts; no other entry may import deploy.
    ["deploy", ["root", "react", "theme", "components", "operations", "cli", "render", "reactRender", "design"]],
    // Design may import zod, the schema and the registry (checked as a leaf below); it never reaches an
    // optional entry. It may reach the root graph only transitively through the schema and registry.
    [
      "design",
      [
        "contracts",
        "react",
        "theme",
        "components",
        "operations",
        "cli",
        "render",
        "reactRender",
        "deploy",
        "behaviors",
        "interactions",
        "motion",
        "dock",
        "forms",
        "connectors",
      ],
    ],
    // Behaviours is the framework-free core: it may reach the root graph and contracts
    // (checked as a leaf below), never a framework adapter or local tooling.
    ["behaviors", ["react", "theme", "components", "operations", "cli", "render", "reactRender", "deploy", "design"]],
    ["contracts", ["behaviors"]],
    ["deploy", ["behaviors"]],
    // Interactions is a framework-free leaf: it imports only DOM types and itself,
    // never a framework adapter, root graph or local tooling.
    [
      "interactions",
      [
        "root",
        "react",
        "theme",
        "components",
        "operations",
        "cli",
        "render",
        "reactRender",
        "deploy",
        "behaviors",
        "design",
      ],
    ],
    // Motion is a framework-free core: it may reach the root graph (types) and nothing else (checked as a leaf below).
    [
      "motion",
      [
        "react",
        "theme",
        "components",
        "operations",
        "cli",
        "render",
        "reactRender",
        "deploy",
        "interactions",
        "design",
      ],
    ],
    // Dock, forms and connectors are framework-free entries: never a framework adapter,
    // local tooling or deploy.
    ["dock", ["react", "theme", "components", "operations", "cli", "render", "reactRender", "deploy", "design"]],
    ["forms", ["react", "theme", "components", "operations", "cli", "render", "reactRender", "deploy", "design"]],
    ["connectors", ["react", "theme", "components", "operations", "cli", "render", "reactRender", "deploy", "design"]],
    // Attestation is a framework-free leaf (checked below). Its entry reaches no provider adapter.
    [
      "attestation",
      [
        "root",
        "react",
        "theme",
        "components",
        "operations",
        "cli",
        "render",
        "reactRender",
        "deploy",
        "design",
        "attestationAppCheck",
      ],
    ],
  ];

  for (const [entryName, forbiddenEntries] of rules) {
    const start = entryFiles[entryName];
    if (!graph.has(start)) {
      errors.push(`Missing ${entryName} entry: ${displayPath(start, absoluteRoot)}`);
      continue;
    }

    const chain = findPath(graph, start, (file) => forbiddenEntries.includes(entryOf(file)));
    if (chain) {
      errors.push(
        `${entryName} entry reaches a forbidden optional entry: ${chain
          .map((file) => displayPath(file, absoluteRoot))
          .join(" -> ")}`,
      );
    }

    {
      const externalImport = findExternalImportPath(graph, start, externalFirebaseImports);
      if (externalImport) {
        errors.push(
          `${entryName} entry reaches forbidden Firebase module: ${externalImport.chain
            .map((file) => displayPath(file, absoluteRoot))
            .join(" -> ")} -> import ${JSON.stringify(externalImport.specifier)}`,
        );
      }
    }
  }

  for (const cycle of findCycles(graph)) {
    errors.push(`Dependency cycle: ${cycle.map((file) => displayPath(file, absoluteRoot)).join(" -> ")}`);
  }

  errors.push(...(await verifyContractsLeaf(absoluteRoot, files)));
  errors.push(...(await verifyBehaviorsLeaf(absoluteRoot, files)));
  errors.push(...(await verifyInteractionsLeaf(absoluteRoot, files)));
  errors.push(...(await verifyMotionLeaf(absoluteRoot, files)));
  errors.push(...(await verifyDeployLeaf(absoluteRoot, files)));
  errors.push(...(await verifyDesignLeaf(absoluteRoot, files)));
  errors.push(...(await verifyTextLeaf(absoluteRoot, files)));
  errors.push(...(await verifyAgentToolsLeaf(absoluteRoot, files)));
  errors.push(...(await verifyAttestationLeaf(absoluteRoot, files)));
  errors.push(...(await verifyRenderEngine(absoluteRoot, files)));

  return [...new Set(errors)].sort();
}

/**
 * Contracts leaf rule: `src/contracts` imports only `zod`, `src/schema` and itself, and holds no
 * I/O: no `fetch`, no `node:` built-in, no environment read, no provider import.
 */
async function verifyContractsLeaf(projectRoot, files) {
  const errors = [];
  const contractsRoot = resolve(projectRoot, "src/contracts");
  const schemaRoot = resolve(projectRoot, "src/schema");
  const options = loadCompilerOptions(projectRoot);
  for (const file of files.filter((path) => isInside(contractsRoot, path))) {
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    for (const specifier of collectSpecifiers(text, file)) {
      if (specifier === "zod") continue;
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (!specifier.startsWith(".") || !target || !(isInside(contractsRoot, target) || isInside(schemaRoot, target))) {
        errors.push(`contracts leaf rule: ${label} imports ${specifier}`);
      }
    }
    const code = stripComments(text);
    if (/\bfetch\s*\(/.test(code)) errors.push(`contracts leaf rule: ${label} calls fetch`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`contracts leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/**
 * Behaviours leaf rule: `src/behaviors` imports only `zod`, itself, the root
 * registry types, `src/contracts` and the text catalogue (`src/text`) — no framework, no `node:` built-in, no
 * environment read — so `/behaviors` loads with no framework installed and a
 * future framework adapter stays a thin layer over it.
 */
async function verifyBehaviorsLeaf(projectRoot, files) {
  const errors = [];
  const behaviorsRoot = resolve(projectRoot, "src/behaviors");
  const allowedRoots = ["src/behaviors", "src/registry", "src/contracts", "src/schema", "src/text"].map((path) =>
    resolve(projectRoot, path),
  );
  const options = loadCompilerOptions(projectRoot);
  for (const file of files.filter((path) => isInside(behaviorsRoot, path))) {
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    for (const specifier of collectSpecifiers(text, file)) {
      if (specifier === "zod") continue;
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (!specifier.startsWith(".") || !target || !allowedRoots.some((root) => isInside(root, target))) {
        errors.push(`behaviors leaf rule: ${label} imports ${specifier}`);
      }
    }
    const code = stripComments(text);
    if (/["']node:[^"']+["']/.test(code)) errors.push(`behaviors leaf rule: ${label} imports a node: built-in`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`behaviors leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/**
 * Interactions leaf rule: `src/interactions` imports only DOM types and itself,
 * no framework, no `node:` built-in, no environment read — so `/interactions`
 * loads with no framework installed and a future framework adapter stays a thin
 * layer over it.
 */
async function verifyInteractionsLeaf(projectRoot, files) {
  const errors = [];
  const interactionsRoot = resolve(projectRoot, "src/interactions");
  const allowedRoots = ["src/interactions"].map((path) => resolve(projectRoot, path));
  const options = loadCompilerOptions(projectRoot);
  for (const file of files.filter((path) => isInside(interactionsRoot, path))) {
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    for (const specifier of collectSpecifiers(text, file)) {
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (!specifier.startsWith(".") || !target || !allowedRoots.some((root) => isInside(root, target))) {
        errors.push(`interactions leaf rule: ${label} imports ${specifier}`);
      }
    }
    const code = stripComments(text);
    if (/["']node:[^"']+["']/.test(code)) errors.push(`interactions leaf rule: ${label} imports a node: built-in`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`interactions leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/**
 * Motion leaf rule: `src/motion` imports only the root entry (`src/core`), `zod` and itself, no framework, no
 * `node:` built-in, no environment read, so `/motion` loads with no framework installed and a future framework
 * adapter stays a thin layer over it.
 */
async function verifyMotionLeaf(projectRoot, files) {
  const errors = [];
  const motionRoot = resolve(projectRoot, "src/motion");
  const allowedRoots = ["src/motion", "src/core"].map((path) => resolve(projectRoot, path));
  const options = loadCompilerOptions(projectRoot);
  for (const file of files.filter((path) => isInside(motionRoot, path))) {
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    for (const specifier of collectSpecifiers(text, file)) {
      if (specifier === "zod") continue;
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (!specifier.startsWith(".") || !target || !allowedRoots.some((root) => isInside(root, target))) {
        errors.push(`motion leaf rule: ${label} imports ${specifier}`);
      }
    }
    const code = stripComments(text);
    if (/["']node:[^"']+["']/.test(code)) errors.push(`motion leaf rule: ${label} imports a node: built-in`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`motion leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/**
 * Deploy leaf rule: `src/deploy` imports only `zod`, `src/contracts` and itself, and holds no
 * I/O: no `fetch`, no `node:` built-in, no environment read.
 */
async function verifyDeployLeaf(projectRoot, files) {
  const errors = [];
  const deployRoot = resolve(projectRoot, "src/deploy");
  const contractsRoot = resolve(projectRoot, "src/contracts");
  const options = loadCompilerOptions(projectRoot);
  for (const file of files.filter((path) => isInside(deployRoot, path))) {
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    for (const specifier of collectSpecifiers(text, file)) {
      if (specifier === "zod") continue;
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (!specifier.startsWith(".") || !target || !(isInside(deployRoot, target) || isInside(contractsRoot, target))) {
        errors.push(`deploy leaf rule: ${label} imports ${specifier}`);
      }
    }
    const code = stripComments(text);
    if (/\bfetch\s*\(/.test(code)) errors.push(`deploy leaf rule: ${label} calls fetch`);
    if (/["']node:[^"']+["']/.test(code)) errors.push(`deploy leaf rule: ${label} imports a node: built-in`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`deploy leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/**
 * Design leaf rule: `src/design` imports only `zod`, `src/schema`, `src/registry` and itself, and holds
 * no I/O: no `fetch`, no `node:` built-in, no environment read.
 */
async function verifyDesignLeaf(projectRoot, files) {
  const errors = [];
  const designRoot = resolve(projectRoot, "src/design");
  const allowedRoots = ["src/design", "src/schema", "src/registry"].map((path) => resolve(projectRoot, path));
  const options = loadCompilerOptions(projectRoot);
  for (const file of files.filter((path) => isInside(designRoot, path))) {
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    for (const specifier of collectSpecifiers(text, file)) {
      if (specifier === "zod") continue;
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (!specifier.startsWith(".") || !target || !allowedRoots.some((root) => isInside(root, target))) {
        errors.push(`design leaf rule: ${label} imports ${specifier}`);
      }
    }
    const code = stripComments(text);
    if (/\bfetch\s*\(/.test(code)) errors.push(`design leaf rule: ${label} calls fetch`);
    if (/["']node:[^"']+["']/.test(code)) errors.push(`design leaf rule: ${label} imports a node: built-in`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`design leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/**
 * Agent tools leaf rule: `src/agent-tools` imports only `zod` and itself, holds no `fetch`, `node:` built-in or
 * environment read, and no other source imports it.
 */
async function verifyAgentToolsLeaf(projectRoot, files) {
  const errors = [];
  const toolsRoot = resolve(projectRoot, "src/agent-tools");
  const options = loadCompilerOptions(projectRoot);
  for (const file of files) {
    const inside = isInside(toolsRoot, file);
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    for (const specifier of collectSpecifiers(text, file)) {
      const target =
        packageEntry(specifier, projectRoot) ??
        ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      const local = target !== undefined && isInside(toolsRoot, target);
      if (inside && specifier !== "zod" && !(specifier.startsWith(".") && local)) {
        errors.push(`agent tools leaf rule: ${label} imports ${specifier}`);
      }
      if (!inside && local) errors.push(`agent tools leaf rule: ${label} imports the entry: ${specifier}`);
    }
    if (!inside) continue;
    const code = stripComments(text);
    if (/\bfetch\s*\(/.test(code)) errors.push(`agent tools leaf rule: ${label} calls fetch`);
    if (/["']node:[^"']+["']/.test(code)) errors.push(`agent tools leaf rule: ${label} imports a node: built-in`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`agent tools leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/** Text leaf rule: `src/text` imports only `zod` and itself, and holds no `fetch`, `node:` built-in or environment read. */
async function verifyTextLeaf(projectRoot, files) {
  const errors = [];
  const textRoot = resolve(projectRoot, "src/text");
  const options = loadCompilerOptions(projectRoot);
  // The document functions also read the component and site annotations; the catalogue stays a leaf.
  const documentFile = resolve(textRoot, "document.ts");
  const documentRoots = [textRoot, resolve(projectRoot, "src/registry"), resolve(projectRoot, "src/schema")];
  for (const file of files.filter((path) => isInside(textRoot, path))) {
    const roots = file === documentFile ? documentRoots : [textRoot];
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    for (const specifier of collectSpecifiers(text, file)) {
      if (specifier === "zod") continue;
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (!specifier.startsWith(".") || !target || !roots.some((root) => isInside(root, target))) {
        errors.push(`text leaf rule: ${label} imports ${specifier}`);
      }
    }
    const code = stripComments(text);
    if (/\bfetch\s*\(/.test(code)) errors.push(`text leaf rule: ${label} calls fetch`);
    if (/["']node:[^"']+["']/.test(code)) errors.push(`text leaf rule: ${label} imports a node: built-in`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`text leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/** The provider modules the App Check adapter loads, by `import()` only. */
const APP_CHECK_MODULES = new Set(["firebase/app", "firebase/app-check"]);

/**
 * Attestation leaf rule: `src/attestation` imports only `zod` and itself, and holds no `fetch`, `node:` built-in or
 * environment read. Only `src/attestation/app-check` may name `firebase`, and only with `import()`: never a
 * top-level import or export.
 */
async function verifyAttestationLeaf(projectRoot, files) {
  const errors = [];
  const attestationRoot = resolve(projectRoot, "src/attestation");
  const adapterRoot = resolve(attestationRoot, "app-check");
  const options = loadCompilerOptions(projectRoot);
  for (const file of files.filter((path) => isInside(attestationRoot, path))) {
    const label = displayPath(file, projectRoot);
    const text = await readFile(file, "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const topLevel = new Set(
      source.statements
        .filter((node) => (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier)
        .map((node) => node.moduleSpecifier.text),
    );
    for (const specifier of collectSpecifiers(text, file)) {
      if (specifier === "zod") continue;
      if (isInside(adapterRoot, file) && APP_CHECK_MODULES.has(specifier) && !topLevel.has(specifier)) continue;
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (!specifier.startsWith(".") || !target || !isInside(attestationRoot, target)) {
        errors.push(`attestation leaf rule: ${label} imports ${specifier}`);
      }
    }
    const code = stripComments(text);
    if (/\bfetch\s*\(/.test(code)) errors.push(`attestation leaf rule: ${label} calls fetch`);
    if (/["']node:[^"']+["']/.test(code)) errors.push(`attestation leaf rule: ${label} imports a node: built-in`);
    if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
      errors.push(`attestation leaf rule: ${label} reads the environment`);
  }
  return errors;
}

/** External packages the render engine may import at run time. */
const RENDER_EXTERNALS = new Set(["react", "react-dom/server", "react-markdown", "zod"]);
/** The only file under `src/render` that may call `fetch`: the browser bundle's same-origin data-file read. */
const RENDER_FETCH_ALLOWED = "src/render/browser/data-file.ts";

/** Runtime (value) import specifiers: `import type`, `export type` and all-type named imports are skipped. */
function collectRuntimeSpecifiers(sourceText, fileName) {
  const sourceFile = ts.createSourceFile(
    fileName,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const specifiers = [];
  for (const node of sourceFile.statements) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const clause = node.importClause;
      const typeOnly =
        clause &&
        (clause.isTypeOnly ||
          (!clause.name &&
            clause.namedBindings &&
            ts.isNamedImports(clause.namedBindings) &&
            clause.namedBindings.elements.length > 0 &&
            clause.namedBindings.elements.every((element) => element.isTypeOnly)));
      if (!typeOnly) specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier) &&
      !node.isTypeOnly
    ) {
      specifiers.push(node.moduleSpecifier.text);
    }
  }
  return specifiers;
}

/**
 * The React render engine (`./react/render`) and the neutral release helpers (`./render`) are pure. Their run-time
 * graphs reach no port, no fetch client, no local tooling and not the browser bundle; no file in them imports a `node:`
 * built-in, reads the environment or calls `fetch`. Under both `browser` directories the same holds, except one named
 * file that reads the release's own data files.
 */
async function verifyRenderEngine(projectRoot, files) {
  const errors = [];
  const browserRoots = ["src/render/browser", "src/react/render/browser"].map((path) => resolve(projectRoot, path));
  const entries = [ENTRY_PATHS.reactRender, ENTRY_PATHS.render]
    .map((path) => resolve(projectRoot, path))
    .filter((path) => files.includes(path));
  if (entries.length === 0) return errors;
  const options = loadCompilerOptions(projectRoot);
  const forbidden = [
    ...["src/contracts/ports", "src/client/cms-api-client.ts", "src/operations", "src/cli"].map((path) =>
      resolve(projectRoot, path),
    ),
    ...browserRoots,
  ];
  const seen = new Set();
  const queue = entries.map((entry) => [entry]);
  while (queue.length > 0) {
    const chain = queue.shift();
    const file = chain.at(-1);
    if (seen.has(file)) continue;
    seen.add(file);
    const label = chain.map((path) => displayPath(path, projectRoot)).join(" -> ");
    if (forbidden.some((path) => isInside(path, file))) {
      errors.push(`render engine reaches a forbidden module: ${label}`);
      continue;
    }
    const text = await readFile(file, "utf8");
    errors.push(...renderFileProblems(displayPath(file, projectRoot), text, false));
    for (const specifier of collectRuntimeSpecifiers(text, file)) {
      if (!specifier.startsWith(".")) {
        if (!RENDER_EXTERNALS.has(specifier)) errors.push(`render engine imports ${specifier}: ${label}`);
        continue;
      }
      const target = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
      if (target && !target.endsWith(".d.ts")) queue.push([...chain, resolve(target)]);
    }
  }
  for (const file of files.filter((path) => browserRoots.some((root) => isInside(root, path)))) {
    const label = displayPath(file, projectRoot);
    errors.push(...renderFileProblems(label, await readFile(file, "utf8"), label === RENDER_FETCH_ALLOWED));
  }
  return errors;
}

function renderFileProblems(label, text, fetchAllowed) {
  const errors = [];
  const code = stripComments(text);
  if (/["']node:[^"']+["']/.test(code)) errors.push(`render engine rule: ${label} imports a node: built-in`);
  if (/\bprocess\.env\b|\bimport\.meta\.env\b|\bDeno\.env\b/.test(code))
    errors.push(`render engine rule: ${label} reads the environment`);
  if (!fetchAllowed && /(?<![.\w$])fetch(?![\w$])/.test(code)) errors.push(`render engine rule: ${label} uses fetch`);
  return errors;
}

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

async function main() {
  const projectRoot = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
  const errors = await verifyBoundaries(projectRoot);
  if (errors.length > 0) {
    console.error(`Boundary verification failed:\n${errors.map((error) => `- ${error}`).join("\n")}`);
    process.exitCode = 1;
    return;
  }
  console.log("Boundary verification passed.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
