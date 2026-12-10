/**
 * copy-templates.mjs — Copies template JSON files from src/templates/ to dist/templates/.
 *
 * Part of the build pipeline.
 */
import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");
const srcTemplates = join(projectRoot, "src", "templates");
const distTemplates = join(projectRoot, "dist", "templates");

await mkdir(distTemplates, { recursive: true });
await cp(srcTemplates, distTemplates, { recursive: true });

console.log("Templates copied to dist/templates/");
