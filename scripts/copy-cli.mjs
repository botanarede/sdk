/**
 * copy-cli.mjs — Copies the CLI bin entry point to dist/cli/bin/.
 *
 * The CLI is a thin .mjs coordinator that uses dynamic imports at runtime
 * to load bundled modules from dist/. It is copied rather than bundled
 * because it's the entry executable, not a library module.
 *
 * Part of the build pipeline.
 */
import { cp, mkdir, chmod } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");
const srcBin = join(projectRoot, "src", "cli", "bin", "botanarede.mjs");
const distBinDir = join(projectRoot, "dist", "cli", "bin");
const distBin = join(distBinDir, "botanarede.mjs");

await mkdir(distBinDir, { recursive: true });
await cp(srcBin, distBin);
await chmod(distBin, 0o755);

console.log("CLI bin copied to dist/cli/bin/botanarede.mjs");
