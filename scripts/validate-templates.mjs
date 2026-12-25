/**
 * validate-templates.mjs — Post-build template validation.
 *
 * Every JSON template in dist/templates/ (recursively) is a site document. Each one must pass
 * the site-document schema, the default v1 Component Registry, and a trial standalone render with the package's own
 * engine and engine assets (export checks and, for a logo-only document, the logo-only rules) using the built SDK.
 *
 * Exits with code 1 and actionable error context on failure.
 */
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");
const distDir = join(projectRoot, "dist");
const templatesDir = join(distDir, "templates");

/**
 * Recursively enumerate all .json files under a directory.
 * Returns relative paths from the base directory.
 */
async function findJsonFiles(dir, baseDir = dir) {
  const results = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    console.error(`ERROR: Cannot read directory ${dir}: ${error.message}`);
    return results;
  }

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await findJsonFiles(fullPath, baseDir);
      results.push(...nested);
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      results.push(relative(baseDir, fullPath));
    }
  }

  return results.sort();
}

async function main() {
  // Dynamic import from the built dist — use the canonical API
  const { validateTenantConfig, createRegistry, V1_COMPONENT_CONTRACTS, SiteDocumentSchema } = await import(
    join(distDir, "index.mjs")
  );
  const { renderRelease, logoOnlyProblems } = await import(join(distDir, "react", "render", "engine", "index.mjs"));
  const { ENGINE_ASSETS } = await import(join(distDir, "react", "render", "engine", "assets.mjs"));

  const registry = createRegistry(V1_COMPONENT_CONTRACTS);

  const templateFiles = await findJsonFiles(templatesDir);

  if (templateFiles.length === 0) {
    console.error("ERROR: No template files found in dist/templates/");
    process.exitCode = 1;
    return;
  }

  let allPassed = true;

  for (const relPath of templateFiles) {
    const filePath = join(templatesDir, relPath);
    let template;

    try {
      const raw = await readFile(filePath, "utf8");
      template = JSON.parse(raw);
    } catch (error) {
      console.error(`FAIL: ${relPath} — Cannot parse: ${error.message}`);
      allPassed = false;
      continue;
    }

    const errors = [];
    const parsed = SiteDocumentSchema.safeParse(template);
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        errors.push({ code: "schema", path: issue.path.join("."), message: issue.message });
    } else {
      const checked = validateTenantConfig(parsed.data.tenant, registry);
      if (!checked.valid) errors.push(...checked.errors);
      const rendered = renderRelease({
        document: template,
        identity: {
          tenantId: parsed.data.tenant.tenantId,
          revision: 1,
          configRevision: "0".repeat(64),
          kind: logoOnlyProblems(template).length === 0 ? "logo-only" : "full",
        },
        builtAt: "2000-01-01T00:00:00.000Z",
        data: { dataRevision: 0, publicTables: [], bindings: {} },
        engine: ENGINE_ASSETS,
        standalone: true,
      });
      if (!rendered.ok)
        for (const p of rendered.problems) errors.push({ code: p.code, path: p.path ?? "", message: p.message });
    }
    const result = { valid: errors.length === 0, errors };

    if (!result.valid) {
      console.error(`FAIL: ${relPath} — ${result.errors.length} validation error(s):`);
      for (const err of result.errors) {
        console.error(`  [${err.code}] ${err.path}: ${err.message}`);
      }
      allPassed = false;
    } else {
      console.log(`PASS: ${relPath}`);
    }
  }

  if (!allPassed) {
    console.error("\nTemplate validation FAILED. Fix the errors above.");
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${templateFiles.length} template(s) validated successfully.`);
  }
}

await main();
