import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const EXPECTED_EXPORTS = {
  ".": { types: "./dist/index.d.ts", import: "./dist/index.mjs" },
  "./contracts": { types: "./dist/contracts/index.d.ts", import: "./dist/contracts/index.mjs" },
  "./deploy": { types: "./dist/deploy/index.d.ts", import: "./dist/deploy/index.mjs" },
  "./design": { types: "./dist/design/index.d.ts", import: "./dist/design/index.mjs" },
  "./agent-tools": { types: "./dist/agent-tools/index.d.ts", import: "./dist/agent-tools/index.mjs" },
  "./text": { types: "./dist/text/index.d.ts", import: "./dist/text/index.mjs" },
  "./behaviors": { types: "./dist/behaviors/index.d.ts", import: "./dist/behaviors/index.mjs" },
  "./interactions": { types: "./dist/interactions/index.d.ts", import: "./dist/interactions/index.mjs" },
  "./motion": { types: "./dist/motion/index.d.ts", import: "./dist/motion/index.mjs" },
  "./react": { types: "./dist/react/index.d.ts", import: "./dist/react/index.mjs" },
  "./theme": { types: "./dist/theme/index.d.ts", import: "./dist/theme/index.mjs" },
  "./react/components": { types: "./dist/react/components/index.d.ts", import: "./dist/react/components/index.mjs" },
  "./operations": { types: "./dist/operations/index.d.ts", import: "./dist/operations/index.mjs" },
  "./render": { types: "./dist/render/index.d.ts", import: "./dist/render/index.mjs" },
  // The React render engine, then the same with the runtime's React pair inlined, and the generated engine assets.
  "./react/render": { types: "./dist/react/render/index.d.ts", import: "./dist/react/render/index.mjs" },
  "./react/render/engine": { types: "./dist/react/render/index.d.ts", import: "./dist/react/render/engine/index.mjs" },
  "./react/render/engine-assets": {
    types: "./dist/react/render/engine/assets.d.ts",
    import: "./dist/react/render/engine/assets.mjs",
  },
  "./dock": { types: "./dist/dock/index.d.ts", import: "./dist/dock/index.mjs" },
  "./react/dock": { types: "./dist/react/dock/index.d.ts", import: "./dist/react/dock/index.mjs" },
  "./connectors": { types: "./dist/connectors/index.d.ts", import: "./dist/connectors/index.mjs" },
  "./connectors/testing": {
    types: "./dist/connectors/testing/index.d.ts",
    import: "./dist/connectors/testing/index.mjs",
  },
  "./forms": { types: "./dist/forms/index.d.ts", import: "./dist/forms/index.mjs" },
  "./attestation": { types: "./dist/attestation/index.d.ts", import: "./dist/attestation/index.mjs" },
  "./attestation/app-check": {
    types: "./dist/attestation/app-check/index.d.ts",
    import: "./dist/attestation/app-check/index.mjs",
  },
};

// API implementation entries are not package entries; API implementations live outside the SDK.
const EXPECTED_ARTIFACTS = Object.values(EXPECTED_EXPORTS)
  .flatMap((entry) => [entry.import.replace("./dist/", ""), entry.types.replace("./dist/", "")])
  .concat([
    "templates/hello-world.json",
    // CLI and internal operational modules
    "cli/bin/botanarede.mjs",
    "cli/scaffold.mjs",
    "cli/scaffold.d.ts",
    "operations/adapters/node-filesystem.mjs",
    "operations/adapters/node-filesystem.d.ts",
    "operations/adapters/node-process-executor.mjs",
    "operations/adapters/node-process-executor.d.ts",
    // The render engine's browser runtime (the bundle name is its content hash).
    "react/render/runtime/engine-assets.json",
    "react/render/runtime/icon.svg",
  ])
  .sort();

/** The render runtime bundle, named by its content hash; exactly one must exist. */
export const RUNTIME_BUNDLE = /^react\/render\/runtime\/runtime\.[a-f0-9]{16}\.js$/;
/** The chunk the runtime loads for a form with App Check; exactly one must exist. */
const ATTESTATION_CHUNK = /^react\/render\/runtime\/app-check\.[a-f0-9]{16}\.js$/;

/** tsdown shared chunks: root-level internal modules with content-hash names. */
export const CHUNK = /^[a-zA-Z0-9_-]+-[a-zA-Z0-9_-]+\.(d\.ts|mjs)$/;

async function listFiles(directory, root = directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) return listFiles(path, root);
      return entry.isFile() ? [relative(root, path).split(sep).join("/")] : [];
    }),
  );
  return nested.flat().sort();
}

function collectDeclarationSpecifiers(sourceText, fileName) {
  const sourceFile = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const specifiers = [];

  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      specifiers.push(node.argument.literal.text);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return [...new Set(specifiers)].sort();
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function resolveDeclarationReference(declarationPath, specifier) {
  const target = resolve(dirname(declarationPath), specifier);
  if (target.endsWith(".d.ts")) return target;
  if (target.endsWith(".js") || target.endsWith(".mjs")) {
    return `${target.slice(0, target.lastIndexOf("."))}.d.ts`;
  }
  return `${target}.d.ts`;
}

async function compileStrictConsumer(packageRoot, packageName) {
  const consumerPath = resolve(packageRoot, `.verify-public-entries-${process.pid}.mts`);
  const imports = Object.keys(EXPECTED_EXPORTS)
    .map((key) => `import "${key === "." ? packageName : `${packageName}/${key.slice(2)}`}";`)
    .join("\n");

  try {
    await writeFile(consumerPath, `${imports}\n`, "utf8");
    const program = ts.createProgram([consumerPath], {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2022,
      strict: true,
      noEmit: true,
      skipLibCheck: false,
      types: [],
    });
    const diagnostics = ts.getPreEmitDiagnostics(program);
    if (diagnostics.length === 0) return [];

    const host = {
      getCanonicalFileName: (fileName) => fileName,
      getCurrentDirectory: () => packageRoot,
      getNewLine: () => "\n",
    };
    return [`Strict public-entry consumer failed to compile:\n${ts.formatDiagnostics(diagnostics, host).trim()}`];
  } finally {
    await rm(consumerPath, { force: true });
  }
}

export async function verifyArtifacts(distDirectory = "dist", packageFile = "package.json") {
  const distRoot = resolve(distDirectory);
  const packagePath = resolve(packageFile);
  const packageRoot = dirname(packagePath);
  const errors = [];
  let actualArtifacts = [];

  try {
    actualArtifacts = await listFiles(distRoot);
  } catch (error) {
    errors.push(`Cannot read dist directory ${distRoot}: ${error.message}`);
    return errors;
  }

  const missing = EXPECTED_ARTIFACTS.filter((file) => !actualArtifacts.includes(file));
  const unexpected = actualArtifacts.filter(
    (file) =>
      !EXPECTED_ARTIFACTS.includes(file) &&
      // Allow tsdown shared chunks (internal modules with content-hash names)
      !CHUNK.test(file) &&
      !RUNTIME_BUNDLE.test(file) &&
      !ATTESTATION_CHUNK.test(file),
  );
  if (missing.length > 0) errors.push(`Missing artifacts: ${missing.join(", ")}`);
  if (actualArtifacts.filter((file) => RUNTIME_BUNDLE.test(file)).length !== 1)
    errors.push("Expected exactly one render runtime bundle");
  if (actualArtifacts.filter((file) => ATTESTATION_CHUNK.test(file)).length !== 1)
    errors.push("Expected exactly one render attestation chunk");
  if (unexpected.length > 0) errors.push(`Unexpected artifacts: ${unexpected.join(", ")}`);

  let packageJson;
  try {
    packageJson = JSON.parse(await readFile(packagePath, "utf8"));
  } catch (error) {
    errors.push(`Cannot read package metadata ${packagePath}: ${error.message}`);
    return errors;
  }

  if (packageJson.type !== "module") errors.push('package.json must declare "type": "module"');
  // `./package.json` is exported for tooling only; every other entry must match the verified artifacts.
  const { "./package.json": manifestExport, ...entryExports } = packageJson.exports ?? {};
  if (manifestExport !== "./package.json") errors.push('Package exports must map "./package.json" to itself');
  if (!sameJson(entryExports, EXPECTED_EXPORTS)) {
    errors.push(
      `Package exports must be exactly ${Object.keys(EXPECTED_EXPORTS).join(", ")} with verified artifact targets`,
    );
  }

  const entryDeclarations = Object.values(EXPECTED_EXPORTS).map((entry) => resolve(packageRoot, entry.types));
  // Every declaration that ships (expected artifacts and shared chunks) may be referenced.
  const publicDeclarations = new Set([
    ...entryDeclarations,
    ...actualArtifacts
      .filter((file) => file.endsWith(".d.ts") && (EXPECTED_ARTIFACTS.includes(file) || CHUNK.test(file)))
      .map((file) => resolve(distRoot, file)),
  ]);
  const publicPackageSpecifiers = new Set(
    Object.keys(EXPECTED_EXPORTS).map((key) =>
      key === "." ? packageJson.name : `${packageJson.name}/${key.slice(2)}`,
    ),
  );

  for (const declarationPath of publicDeclarations) {
    let declaration;
    try {
      declaration = await readFile(declarationPath, "utf8");
    } catch {
      continue;
    }

    for (const specifier of collectDeclarationSpecifiers(declaration, declarationPath)) {
      if (specifier.includes("/src/") || specifier.startsWith("src/") || specifier.startsWith("/")) {
        errors.push(`${relative(packageRoot, declarationPath)} references internal source path: ${specifier}`);
      } else if (specifier.startsWith(".")) {
        const target = resolveDeclarationReference(declarationPath, specifier);
        if (!publicDeclarations.has(target)) {
          errors.push(`${relative(packageRoot, declarationPath)} references unpublished declaration: ${specifier}`);
        }
      } else if (
        packageJson.name &&
        specifier.startsWith(`${packageJson.name}/`) &&
        !publicPackageSpecifiers.has(specifier)
      ) {
        errors.push(`${relative(packageRoot, declarationPath)} references unpublished package path: ${specifier}`);
      }
    }
  }

  if (missing.length === 0 && sameJson(entryExports, EXPECTED_EXPORTS) && packageJson.name) {
    errors.push(...(await compileStrictConsumer(packageRoot, packageJson.name)));
  }

  return [...new Set(errors)].sort();
}

async function main() {
  const errors = await verifyArtifacts(process.argv[2], process.argv[3]);
  if (errors.length > 0) {
    console.error(`Artifact verification failed:\n${errors.map((error) => `- ${error}`).join("\n")}`);
    process.exitCode = 1;
    return;
  }
  console.log("Artifact verification passed.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
