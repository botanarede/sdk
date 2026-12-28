import { execFileSync } from "node:child_process";
import { isBuiltin } from "node:module";
import { lstat, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { verifyArtifacts } from "./verify-artifacts.mjs";
import { CREDENTIAL_PATTERNS, parseDenylist } from "./verify-neutrality.mjs";

const provider = /^(?:firebase-admin|@google-cloud\/storage)(?:\/|$)/;
const packageName = /^(@[^/]+\/[^/]+|[^/]+)/;
let stage = "initialization";

/**
 * Pack allow-list: the exact `files` list of the public package and the only paths a
 * tarball may hold. API implementations (`dist/server`, `dist/firebase`, host deploy) never ship.
 * Never widen these to make the check pass.
 */
export const PACKAGE_FILES = [
  "dist/index.mjs",
  "dist/index.d.ts",
  "dist/*-*.mjs",
  "dist/*-*.d.ts",
  "dist/contracts",
  "dist/deploy",
  "dist/design",
  "dist/agent-tools",
  "dist/text",
  "dist/behaviors",
  "dist/interactions",
  "dist/motion",
  "dist/react",
  "dist/theme",
  "dist/operations",
  "dist/render",
  "dist/dock",
  "dist/connectors",
  "dist/forms",
  "dist/attestation",
  "dist/cli",
  "dist/templates",
  "README.md",
  "LICENSE",
  // Required by the ISC licence of the Lucide-derived icon shapes shipped in dist/react/components.
  "NOTICE",
];
export const PACK_ALLOW_LIST = [
  /^package\.json$/,
  /^README\.md$/,
  /^LICENSE$/,
  /^NOTICE$/,
  /^dist\/index\.(?:mjs|d\.ts)$/,
  /^dist\/[a-zA-Z0-9_]+-[a-zA-Z0-9_-]+\.(?:mjs|d\.ts)$/,
  /^dist\/(?:contracts|behaviors|interactions|motion|react|theme|render)\/index\.(?:mjs|d\.ts)$/,
  /^dist\/react\/(?:components|render)\/index\.(?:mjs|d\.ts)$/,
  /^dist\/deploy\/index\.(?:mjs|d\.ts)$/,
  /^dist\/design\/index\.(?:mjs|d\.ts)$/,
  /^dist\/agent-tools\/index\.(?:mjs|d\.ts)$/,
  /^dist\/text\/index\.(?:mjs|d\.ts)$/,
  /^dist\/dock\/index\.(?:mjs|d\.ts)$/,
  /^dist\/react\/dock\/index\.(?:mjs|d\.ts)$/,
  /^dist\/connectors\/(?:testing\/)?index\.(?:mjs|d\.ts)$/,
  /^dist\/forms\/index\.(?:mjs|d\.ts)$/,
  /^dist\/attestation\/(?:app-check\/)?index\.(?:mjs|d\.ts)$/,
  /^dist\/behaviors\/index\.(?:mjs|d\.ts)$/,
  /^dist\/operations\/index\.(?:mjs|d\.ts)$/,
  /^dist\/operations\/adapters\/node-(?:filesystem|process-executor)\.(?:mjs|d\.ts)$/,
  /^dist\/cli\/scaffold\.(?:mjs|d\.ts)$/,
  /^dist\/cli\/bin\/botanarede\.mjs$/,
  /^dist\/templates\/[a-z0-9-]+\.json$/,
  // The render engine's browser runtime and its attestation chunk (content-hashed), asset list and site icon.
  /^dist\/react\/render\/runtime\/(?:(?:runtime|app-check)\.[a-f0-9]{16}\.js|engine-assets\.json|icon\.svg)$/,
  // The self-contained server engine (React pair inlined) and the generated engine-assets module.
  /^dist\/react\/render\/engine\/(?:index\.mjs|assets\.mjs|assets\.d\.ts)$/,
];

/** Errors for packed paths outside the allow-list; `dist/server` and `dist/firebase` are named. */
export function checkPackedPaths(paths) {
  const errors = [];
  for (const path of [...paths].sort()) {
    if (/^dist\/(?:server|firebase)(?:\/|$)/.test(path))
      errors.push(`${path}: API implementation entry in the tarball`);
    else if (!PACK_ALLOW_LIST.some((pattern) => pattern.test(path))) errors.push(`${path}: not in the pack allow-list`);
  }
  return errors;
}

/**
 * Markers of API or host-deploy implementation. A hit in a packed file means
 * implementation code reached the public package. `node:child_process` is allowed only in
 * the local build/preview tooling (`dist/operations`, `dist/cli`). Names of private
 * implementation symbols are never committed: pass them in `PACKAGE_DENYLIST` instead.
 */
export const IMPLEMENTATION_SIGNATURES = [
  { name: "host deploy command", pattern: /firebase\s+deploy|["']deploy["']\s*,\s*["']--only["']/ },
  {
    name: "provider SDK import",
    pattern: /["'](?:firebase-admin|firebase\/(?:firestore|storage|auth|app)|@google-cloud\/storage)(?:\/[^"']*)?["']/,
  },
  // Any scoped package of this organization other than the SDK itself.
  { name: "private package import", pattern: /["']@botanarede\/(?!sdk(?:["'/]))[^"'/]+(?:\/[^"']*)?["']/ },
];

/**
 * Optional extra deny list: identifiers (symbol or package names) that must never appear in a
 * packed file, read from the comma-separated `PACKAGE_DENYLIST` environment variable. It is
 * supplied privately and never committed. Entries are matched case-sensitively as whole words.
 */
export function parsePackageDenylist(value) {
  if (!value) return [];
  return [
    ...new Set(
      value
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0),
    ),
  ];
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function scanImplementationSignatures(path, text, packageDenylist = []) {
  const errors = [];
  // The manifest names build-only devDependencies (for example firebase-admin); only built code is scanned.
  if (!path.startsWith("dist/")) return errors;
  const label = path;
  // The App Check adapter is browser code that loads its provider on demand: in that one module,
  // `import("firebase/app")` is expected. A static import there, or any import elsewhere, is still a hit.
  const scanned =
    path === "dist/attestation/app-check/index.mjs" ? text.replace(/\bimport\(\s*"firebase\/app"\s*\)/g, "") : text;
  for (const { name, pattern } of IMPLEMENTATION_SIGNATURES) {
    if (pattern.test(scanned)) errors.push(`${label}: implementation signature (${name})`);
  }
  // The entry itself is never printed: the list is private.
  if (packageDenylist.some((entry) => new RegExp(`(?<![\\w$])${escapeRegExp(entry)}(?![\\w$])`).test(text))) {
    errors.push(`${label}: implementation signature (package denylist entry)`);
  }
  if (/\bnode:child_process\b/.test(text) && !/^dist\/(?:operations|cli)\//.test(path)) {
    errors.push(`${label}: implementation signature (process spawn outside local tooling)`);
  }
  // The local process adapter passes the parent environment through to the spawned
  // build (`{ ...process.env, ...options.env }`); nothing else may touch the environment.
  if (
    /\bprocess\.env\b/.test(text) &&
    !/^dist\/(?:operations\/(?:index|adapters\/node-process-executor)|node-process-executor-[a-zA-Z0-9_-]+)\.(?:mjs|d\.ts)$/.test(
      path,
    )
  ) {
    errors.push(`${label}: implementation signature (environment read)`);
  }
  return errors;
}

export function inspectPackedFile(path, text, manifest, paths, denylist = []) {
  const errors = [];
  const pathHit = denylist.some((entry) => path.toLowerCase().includes(entry));
  const label = pathHit ? "[redacted path]" : path;
  if (pathHit || denylist.some((entry) => text.toLowerCase().includes(entry))) {
    errors.push(`${label}: contains a denylisted identifier`);
  }
  for (const { name, pattern } of CREDENTIAL_PATTERNS) {
    if (pattern.test(text)) errors.push(`${label}: credential pattern (${name})`);
  }
  if (!/\.(?:mjs|d\.ts)$/.test(path)) return errors;
  // The current builder marks bundled third-party regions. This complements
  // the import checks; it is not a proof about arbitrary bundled code.
  // The server engine inlines React, React DOM, react-markdown and zod on purpose (the same pair as the
  // browser runtime bundle, whatever React the host app provides); it is the only module exempt from this rule.
  if (path !== "dist/react/render/engine/index.mjs" && /^\s*\/\/\s*#region .*node_modules\//m.test(text)) {
    errors.push(`${label}: bundled third-party dependency region`);
  }
  const declared = new Set(
    Object.keys({
      ...manifest.dependencies,
      ...manifest.optionalDependencies,
      ...manifest.peerDependencies,
    }),
  );
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const check = (specifier) => {
    if (specifier.startsWith(".")) {
      const target = resolve("/", dirname(path), specifier).slice(1);
      if (!paths.has(target) && !(path.endsWith(".d.ts") && paths.has(target.replace(/\.[m]?js$/, ".d.ts"))))
        errors.push(`${label}: unresolved internal artifact import`);
    } else if (
      provider.test(specifier) ||
      (specifier !== manifest.name &&
        !specifier.startsWith(`${manifest.name}/`) &&
        !isBuiltin(specifier) &&
        !declared.has(packageName.exec(specifier)?.[0]))
    ) {
      errors.push(`${label}: undeclared or forbidden external import`);
    }
  };
  function visit(node) {
    let literal;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      literal = node.moduleSpecifier;
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      literal = node.argument.literal;
    } else if (ts.isExternalModuleReference(node)) {
      literal = node.expression;
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      literal = node.arguments[0];
    }
    if (literal && ts.isStringLiteralLike(literal)) check(literal.text);
    ts.forEachChild(node, visit);
  }
  visit(source);
  for (const reference of source.referencedFiles)
    check(reference.fileName.startsWith(".") ? reference.fileName : "./" + reference.fileName);
  for (const reference of source.typeReferenceDirectives) check(reference.fileName);
  return [...new Set(errors)];
}

const exec = (command, args, cwd) =>
  execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: 30_000,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_PATH: "", NODE_OPTIONS: "" },
  });

async function main() {
  const denylist = parseDenylist(process.env.TENANT_DENYLIST);
  const packageDenylist = parsePackageDenylist(process.env.PACKAGE_DENYLIST);
  if (process.argv.includes("--release") && !denylist.length) {
    throw new Error("Release verification requires a privately supplied TENANT_DENYLIST.");
  }
  const project = resolve(import.meta.dirname, "..");
  const fixture = await mkdtemp(resolve(await realpath(tmpdir()), "cms-packed-consumer-"));
  try {
    stage = "pack";
    exec("pnpm", ["pack", "--pack-destination", fixture], project);
    const archives = await readdir(fixture);
    if (archives.length !== 1 || !archives[0].endsWith(".tgz")) throw new Error("Expected one SDK tarball.");
    const archive = resolve(fixture, archives[0]);
    const entries = exec("tar", ["-tzf", archive], fixture).trim().split("\n");
    const paths = new Set(entries.map((entry) => entry.slice(8)));
    const details = exec("tar", ["-tvzf", archive], fixture).trim().split("\n");
    if (
      entries.length !== paths.size ||
      !paths.has("package.json") ||
      details.length !== entries.length ||
      details.some((entry) => !entry.startsWith("-")) ||
      entries.some((entry) => !entry.startsWith("package/"))
    ) {
      throw new Error("Archive contains undeclared, unexpected or non-regular entries.");
    }
    console.log(
      `Packed files (${paths.size}):\n${[...paths]
        .sort()
        .map((path) => `  ${path}`)
        .join("\n")}`,
    );
    const pathErrors = checkPackedPaths(paths);
    if (pathErrors.length) throw new Error(`Pack allow-list failed:\n${pathErrors.join("\n")}`);
    exec("tar", ["-xzf", archive, "-C", fixture], fixture);
    const extracted = resolve(fixture, "package");
    const manifest = JSON.parse(await readFile(resolve(extracted, "package.json"), "utf8"));
    if (
      manifest.name !== "@botanarede/sdk" ||
      JSON.stringify(manifest.files) !== JSON.stringify(PACKAGE_FILES) ||
      manifest.bin?.botanarede !== "./dist/cli/bin/botanarede.mjs"
    ) {
      throw new Error("Unexpected packed package identity, files allowlist or CLI entry.");
    }
    const errors = [];
    for (const path of paths) {
      const bytes = await readFile(resolve(extracted, path));
      if (bytes.includes(0)) throw new Error("Unexpected non-text content in archive.");
      const contents = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      errors.push(...inspectPackedFile(path, contents, manifest, paths, denylist));
      errors.push(...scanImplementationSignatures(path, contents, packageDenylist));
    }
    if (errors.length) throw new Error(errors.join("\n"));

    const npm = process.argv.includes("--npm");
    const offline = process.argv.includes("--offline");
    const install = (packages) =>
      exec(
        npm ? "npm" : "pnpm",
        [
          ...(npm
            ? [
                "install",
                "--strict-peer-deps",
                "--no-legacy-peer-deps",
                "--no-audit",
                "--no-fund",
                "--fetch-retries=0",
                "--fetch-timeout=10000",
              ]
            : [
                "add",
                "--strict-peer-dependencies",
                "--config.auto-install-peers=false",
                "--config.node-linker=isolated",
                "--config.package-import-method=copy",
                "--config.fetch-retries=0",
                "--config.fetch-timeout=10000",
              ]),
          "--ignore-scripts",
          offline ? "--offline" : "--prefer-offline",
          ...packages,
        ],
        fixture,
      );
    const importEntries = (entries) =>
      exec(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
      for (const name of ${JSON.stringify(entries)}) {
        const url = import.meta.resolve(name);
        if (!url.startsWith(new URL("./node_modules/", import.meta.url).href)) {
          throw new Error("Entry resolved outside the clean consumer");
        }
        await import(url);
      }
    `,
        ],
        fixture,
      );
    // Install the tarball and mandatory peer only. Optional peers cannot leak from the checkout.
    const sourceManifest = JSON.parse(await readFile(resolve(project, "package.json"), "utf8"));
    await writeFile(
      resolve(fixture, "package.json"),
      JSON.stringify({
        private: true,
        type: "module",
        packageManager: sourceManifest.packageManager,
      }) + "\n",
    );
    stage = "install mandatory dependencies";
    // Match the SDK's exercised versions, not whichever optional peers are latest.
    install([archive, "zod@4.4.3"]);
    const root = await installedPackageRoot(fixture);
    for (const name of Object.keys(manifest.peerDependenciesMeta).filter(
      (name) => manifest.peerDependenciesMeta[name].optional,
    )) {
      try {
        await lstat(resolve(fixture, "node_modules", name));
        throw new Error(`Unexpected optional peer: ${name}`);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    const core = [
      manifest.name,
      manifest.name + "/theme",
      manifest.name + "/contracts",
      manifest.name + "/design",
      manifest.name + "/agent-tools",
      manifest.name + "/text",
      manifest.name + "/behaviors",
      manifest.name + "/interactions",
      manifest.name + "/motion",
      manifest.name + "/operations",
      manifest.name + "/dock",
      manifest.name + "/connectors",
      manifest.name + "/connectors/testing",
      manifest.name + "/attestation",
      manifest.name + "/attestation/app-check",
    ];
    stage = "import core entries";
    importEntries(core);
    stage = "typecheck core entries";
    await compileConsumer(fixture, core);
    stage = "install optional dependencies";
    install(["react@19.2.7", "react-dom@19.2.7", "react-markdown@10.1.0", "@types/react@19.2.17"]);
    stage = "import optional entries";
    // `./package.json` is metadata, not a code entry; it is not imported or compiled.
    const publicEntries = Object.keys(manifest.exports)
      .filter((key) => key !== "./package.json")
      .map((key) => (key === "." ? manifest.name : manifest.name + key.slice(1)));
    importEntries(publicEntries);
    stage = "consumer typecheck";
    await compileConsumer(fixture, publicEntries);
    stage = "verify installed artifacts";
    const artifactErrors = await verifyArtifacts(resolve(root, "dist"), resolve(root, "package.json"));
    if (artifactErrors.length) {
      throw new Error(`${artifactErrors.length} artifact check(s) failed:\n${artifactErrors.join("\n")}`);
    }
    console.log(
      `Verified ${paths.size} packed files in a clean ${npm ? "npm" : "pnpm"} consumer, with and without optional peers (${denylist.length} denylist entries, ${packageDenylist.length} package denylist entries).`,
    );
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
}

// The isolated linker installs the SDK as a symlink. Artifact checks must run on the real
// directory, otherwise non-hoisted dependencies (for example csstype) are unresolvable.
export async function installedPackageRoot(fixture) {
  return realpath(resolve(fixture, "node_modules/@botanarede/sdk"));
}

async function compileConsumer(fixture, entries) {
  const source = resolve(fixture, "consumer.mts");
  await writeFile(source, entries.map((name) => `import ${JSON.stringify(name)};`).join("\n"));
  const program = ts.createProgram([source], {
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    target: ts.ScriptTarget.ES2022,
    strict: true,
    noEmit: true,
    skipLibCheck: false,
    noUncheckedSideEffectImports: true,
    types: [],
  });
  if (
    program
      .getSourceFiles()
      .some((file) => !program.isSourceFileDefaultLibrary(file) && !file.fileName.startsWith(fixture + sep))
  ) {
    throw new Error("Declaration resolved outside the clean consumer.");
  }
  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.length) {
    const codes = [...new Set(diagnostics.map(({ code }) => `TS${code}`))];
    throw new Error(`Strict NodeNext compilation failed: ${codes.join(", ")}.`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch((error) => {
    // Do not print subprocess stdout/stderr, which may contain artifact data.
    const output = `${error.stderr ?? ""}\n${error.stdout ?? ""}`;
    const code = output.match(
      /\b(?:ERR_PNPM_[A-Z_]+|ERESOLVE|ENOTCACHED|EAI_AGAIN|ENOTFOUND|ETIMEDOUT|ECONNREFUSED)\b/,
    )?.[0];
    console.error(
      `Package verification failed at ${stage}:`,
      error.status === undefined
        ? error.message
        : `subprocess failed (exit ${error.status}${code ? `; ${code}` : ""}${error.code ? `; ${error.code}` : ""})`,
    );
    process.exitCode = 1;
  });
}
