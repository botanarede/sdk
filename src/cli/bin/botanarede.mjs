#!/usr/bin/env node
/**
 * @botanarede/sdk CLI (`botanarede`) — thin coordinator for project operations.
 *
 * Architecture: argument parsing, adapter wiring, and delegation.
 * No business logic lives in this layer.
 *
 * Commands (the SDK engine, no external framework):
 *   init [--template <name>] [--name <project-name>]  — write site.json, package.json, .gitignore
 *   dev [--port <number>]                             — build, serve out/ on 127.0.0.1, rebuild on change
 *   stop                                              — stop the local server
 *   build [--output <dir>] [--base-path <path>]       — render site.json into a static folder (out/)
 *   (serve is internal: the detached process `dev` starts)
 *
 * The CLI does not deploy; docs/deploy-static.md explains how to host the folder.
 *
 * Truthful exit codes (0=success, 1=failure).
 * No credentials in stdout/stderr.
 */
import { resolve as pathResolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** Structured progress message. */
function log(stage, message) {
  console.log(`[botanarede:${stage}] ${message}`);
}

/** Structured error message. */
function error(stage, message) {
  console.error(`[botanarede:${stage}] ERROR: ${message}`);
}

/** Options that require a value (not boolean flags). */
const VALUE_OPTIONS = new Set(["template", "name", "port", "output", "target", "project", "base-path"]);

/** Parse CLI arguments into a command and options object. */
function parseArgs(argv) {
  const args = argv.slice(2);
  const command = args[0] && !args[0].startsWith("--") ? args[0] : "help";
  const options = {};
  let i = command === "help" && (!args[0] || args[0].startsWith("--")) ? 0 : 1;
  while (i < args.length) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      if (VALUE_OPTIONS.has(key)) {
        const next = args[i + 1];
        if (!next || next.startsWith("--")) {
          return { command: null, options: {}, error: `Option --${key} requires a value.` };
        }
        options[key] = next;
        i += 2;
      } else {
        const next = args[i + 1];
        if (next && !next.startsWith("--")) {
          options[key] = next;
          i += 2;
        } else {
          options[key] = true;
          i += 1;
        }
      }
    } else {
      // Positional arguments
      options._positional = options._positional || [];
      options._positional.push(arg);
      i += 1;
    }
  }
  return { command, options, error: null };
}

/** Resolve the templates directory (relative to CLI location in dist). */
function resolveTemplatesDir() {
  // In development: project-root/dist/templates
  // In package: @botanarede/sdk/dist/templates
  // We resolve from this file's location — the bin is at dist/cli/bin/botanarede.mjs
  // Templates are at dist/templates/
  return pathResolve(__dirname, "..", "..", "templates");
}

/** The version of the package this CLI ships in (the bin is at dist/cli/bin/, the package.json three levels up). */
async function readSdkVersion() {
  const raw = await readFile(pathResolve(__dirname, "..", "..", "..", "package.json"), "utf-8");
  return JSON.parse(raw).version;
}

/** The site document file of a project. */
const SITE_FILE = "site.json";

/** Load the site document from the current project directory; null when there is none. */
async function loadSiteDocument(projectDir) {
  const documentPath = pathResolve(projectDir, SITE_FILE);
  try {
    const raw = await readFile(documentPath, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return null;
    }
    // JSON parse error or permission error — report generic message (no credentials in output)
    // eslint-disable-next-line preserve-caught-error -- the cause is dropped on purpose: it may quote file content.
    throw new Error(`Failed to read ${SITE_FILE}: file is malformed or inaccessible.`);
  }
}

/** The package's own render engine and engine assets (same build, so the React pair matches). */
async function loadEngine() {
  const { renderRelease, canonicalJson, sha256Hex, logoOnlyProblems } =
    await import("../../react/render/engine/index.mjs");
  const { ENGINE_ASSETS } = await import("../../react/render/engine/assets.mjs");
  return { render: renderRelease, assets: ENGINE_ASSETS, canonicalJson, sha256Hex, logoOnlyProblems };
}

/** Build the project's site document into `outputPath`; prints the engine's problems on failure. */
async function runBuild(stage, projectDir, outputPath, report = (line) => console.error(line), basePath = undefined) {
  const { buildSite, NodeFilesystem, NodeReleaseOutput } = await import("../../operations/index.mjs");
  const result = await buildSite(
    { projectPath: projectDir, outputPath, ...(basePath !== undefined ? { basePath } : {}) },
    { filesystem: new NodeFilesystem(), output: new NodeReleaseOutput(), engine: await loadEngine() },
  );
  if (!result.ok) {
    report(`[botanarede:${stage}] ERROR: Build failed at stage: ${result.failure.stage} (${result.failure.code})`);
    for (const problem of result.failure.problems ?? []) report(`  ${problem}`);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Command Handlers
// ---------------------------------------------------------------------------

async function handleInit(options) {
  const template = options.template || "hello-world";
  const targetDir = options._positional?.[0] ? pathResolve(process.cwd(), options._positional[0]) : process.cwd();
  const projectName = options.name || undefined;

  log("init", `Scaffolding project with template: ${template}`);

  // Dynamic import to keep the CLI thin and avoid loading everything at parse time
  const { scaffoldProject } = await import("../scaffold.mjs");
  const { NodeFilesystem } = await import("../../operations/adapters/node-filesystem.mjs");

  const filesystem = new NodeFilesystem();
  const templatesDir = resolveTemplatesDir();

  const { siteProblems } = await import("../../operations/index.mjs");
  const engine = await loadEngine();
  const checkDocument = (document) => siteProblems(document, engine);
  const sdkVersion = await readSdkVersion();

  const result = await scaffoldProject(
    { targetDir, template, projectName },
    { filesystem, templatesDir, checkDocument, sdkVersion },
  );

  if (!result.ok) {
    error("init", result.message);
    if (result.validationErrors) {
      for (const ve of result.validationErrors) {
        console.error(`  ${ve}`);
      }
    }
    process.exitCode = 1;
    return;
  }

  log("init", `Project scaffolded successfully at: ${result.projectDir}`);
  log("init", `Files created: ${result.filesCreated.join(", ")}`);
  log("init", "Run 'npm install' or 'pnpm install' in the project directory to complete setup.");
  log("init", `Next steps: cd ${result.projectDir} && pnpm install && botanarede dev`);
}

/** Parse `--port` (default 3000); null when invalid. */
function parsePort(stage, options) {
  const port = options.port ? parseInt(options.port, 10) : 3000;
  if (Number.isNaN(port) || port < 1 || port > 65535) {
    error(stage, `Invalid port: "${options.port}". Must be a number between 1 and 65535.`);
    process.exitCode = 1;
    return null;
  }
  return port;
}

async function handleDev(options) {
  const projectDir = process.cwd();
  const document = await loadSiteDocument(projectDir);
  const tenantId = document?.tenant?.tenantId;

  if (typeof tenantId !== "string") {
    error("dev", `No ${SITE_FILE} with a tenant id found in current directory.`);
    process.exitCode = 1;
    return;
  }
  const port = parsePort("dev", options);
  if (port === null) return;

  // Build first, so a broken site document fails here with its problems.
  log("dev", `Building ${SITE_FILE} with the SDK engine`);
  const built = await runBuild("dev", projectDir, pathResolve(projectDir, "out"));
  if (!built.ok) {
    process.exitCode = 1;
    return;
  }

  const { startPreview, NodeProcessExecutor, NodeFilesystem } = await import("../../operations/index.mjs");
  const stateDir = pathResolve(projectDir, ".cms");
  // The preview process is this CLI's own loopback static server (no external framework); argv, so no shell and
  // paths with spaces need no quoting.
  const command = [process.execPath, __filename, "serve", "--port", String(port)];

  const result = await startPreview(
    { tenantId, projectPath: projectDir, command, port, stateDir },
    { processExecutor: new NodeProcessExecutor(), filesystem: new NodeFilesystem() },
  );

  switch (result.action) {
    case "started":
      log(
        "dev",
        `Serving out/ on http://127.0.0.1:${result.port} (PID: ${result.pid}); rebuilds when ${SITE_FILE} changes`,
      );
      log("dev", "Log: .cms/dev.log. Stop with: botanarede stop");
      break;
    case "already-running":
      log("dev", `Development server already running on http://127.0.0.1:${result.port} (PID: ${result.pid})`);
      break;
    case "start-failed":
    case "state-unreadable":
      error("dev", result.message);
      process.exitCode = 1;
      break;
    default:
      error("dev", `Unexpected preview result: ${result.action}`);
      process.exitCode = 1;
  }
}

/** Internal: the detached preview process `dev` starts (not listed in the help). Logs to `.cms/dev.log`. */
async function handleServe(options) {
  const projectDir = process.cwd();
  const port = parsePort("serve", options);
  if (port === null) return;
  const { appendFileSync, mkdirSync } = await import("node:fs");
  mkdirSync(pathResolve(projectDir, ".cms"), { recursive: true });
  const logFile = pathResolve(projectDir, ".cms", "dev.log");
  const write = (line) => appendFileSync(logFile, `${line}\n`);
  const { runDevServer, previewTokenFromEnvironment } = await import("../../operations/index.mjs");
  const outputPath = pathResolve(projectDir, "out");
  await runDevServer({
    outputPath,
    documentPath: pathResolve(projectDir, SITE_FILE),
    port,
    previewToken: previewTokenFromEnvironment(),
    build: () => runBuild("serve", projectDir, outputPath, write),
    log: (message) => write(`[botanarede:serve] ${message}`),
  });
}

async function handleStop(_options) {
  const projectDir = process.cwd();
  const document = await loadSiteDocument(projectDir);
  const tenantId = document?.tenant?.tenantId;

  if (typeof tenantId !== "string") {
    error("stop", `No ${SITE_FILE} with a tenant id found in current directory.`);
    process.exitCode = 1;
    return;
  }

  log("stop", `Stopping preview for tenant: ${tenantId}`);

  const { stopPreview } = await import("../../operations/index.mjs");
  const { NodeProcessExecutor } = await import("../../operations/adapters/node-process-executor.mjs");
  const { NodeFilesystem } = await import("../../operations/adapters/node-filesystem.mjs");

  const stateDir = pathResolve(projectDir, ".cms");

  const result = await stopPreview(
    {
      tenantId: tenantId,
      projectPath: projectDir,
      stateDir,
    },
    {
      processExecutor: new NodeProcessExecutor(),
      filesystem: new NodeFilesystem(),
    },
  );

  switch (result.action) {
    case "stopped":
      log("stop", `Preview stopped (PID: ${result.pid})`);
      break;
    case "stale-removed":
      log("stop", `Stale preview state removed (PID: ${result.pid})`);
      break;
    case "not-running":
      log("stop", "No preview is running.");
      break;
    case "stop-failed":
      error("stop", result.message);
      process.exitCode = 1;
      break;
    default:
      error("stop", `Unexpected stop result: ${result.action}`);
      process.exitCode = 1;
  }
}

async function handleBuild(options) {
  const projectDir = process.cwd();
  const document = await loadSiteDocument(projectDir);

  if (!document) {
    error("build", `No ${SITE_FILE} found in current directory.`);
    process.exitCode = 1;
    return;
  }

  const outputPath = options.output ? pathResolve(projectDir, options.output) : pathResolve(projectDir, "out");

  log("build", `Building ${SITE_FILE} with the SDK engine`);
  const result = await runBuild("build", projectDir, outputPath, undefined, options["base-path"]);
  if (!result.ok) {
    process.exitCode = 1;
    return;
  }
  log("build", `Build completed successfully. Output: ${result.outputPath} (${result.files} files)`);
}

function showHelp() {
  console.log(`
@botanarede/sdk CLI (botanarede)

Commands:
  init [dir] [--template <name>] [--name <name>]  Scaffold a new project
  dev [--port <number>]                            Build, then serve out/ on 127.0.0.1 and rebuild on change
  stop                                             Stop the local server
  build [--output <dir>] [--base-path <path>]      Build site.json into a static folder (default out/);\n                                                   --base-path prefixes every emitted URL (project sites)

Templates:
  hello-world     The Bota na Rede logo, centred (default)

Options:
  --help          Show this help message
`);
}

// ---------------------------------------------------------------------------
// Main Entry
// ---------------------------------------------------------------------------

async function main() {
  const { command, options, error: parseError } = parseArgs(process.argv);

  if (parseError) {
    error("cli", parseError);
    process.exitCode = 1;
    return;
  }

  if (options.help || command === "help") {
    showHelp();
    return;
  }

  switch (command) {
    case "init":
      await handleInit(options);
      break;
    case "dev":
      await handleDev(options);
      break;
    case "stop":
      await handleStop(options);
      break;
    case "build":
      await handleBuild(options);
      break;
    case "serve":
      await handleServe(options);
      break;
    default:
      error("cli", `Unknown command: "${command}". Run "cms --help" for usage.`);
      process.exitCode = 1;
  }
}

main().catch(() => {
  // Never expose raw error messages that could contain credentials
  error("cli", "An unexpected error occurred.");
  process.exitCode = 1;
});
