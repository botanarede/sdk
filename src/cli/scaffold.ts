/**
 * Scaffold Service — generates a new project from a validated template.
 *
 * Architecture: scaffolding is a service, not CLI business logic.
 * The template is a site document, checked with the engine's rules before any write.
 * No partial project files on validation failure.
 * Actionable error context.
 *
 * Generates: `site.json` (the site document), `package.json` and `.gitignore`. No external framework, no host config.
 */
import type { FilesystemPort } from "../operations/filesystem-port.js";
import type { ScaffoldConfig, ScaffoldResult, TemplateId } from "./scaffold-types.js";
import { validateTenantConfig } from "../validation/index.js";
import { createRegistry, V1_COMPONENT_CONTRACTS } from "../registry/index.js";
import { SiteDocumentSchema } from "../schema/index.js";

/** The SDK package name the generated project depends on. */
export const SDK_PACKAGE_NAME = "@botanarede/sdk";

/** The CLI bin name the generated scripts call. */
export const CLI_BIN_NAME = "botanarede";

/** Bundled templates, read from the package's `dist/templates/`. */
const TEMPLATE_FILES: Record<TemplateId, string> = {
  "hello-world": "hello-world.json",
};

function generatePackageJson(projectName: string, sdkVersion: string): string {
  return `${JSON.stringify(
    {
      name: projectName,
      version: "0.1.0",
      private: true,
      type: "module",
      scripts: { dev: `${CLI_BIN_NAME} dev`, build: `${CLI_BIN_NAME} build` },
      // Exact, like the README's `--save-exact`: while the SDK is 0.x a patch release may break a site.
      dependencies: { [SDK_PACKAGE_NAME]: sdkVersion },
    },
    null,
    2,
  )}\n`;
}

function generateGitignore(): string {
  return `node_modules/
out/
.cms/
`;
}

/**
 * Dependencies required by scaffoldProject.
 */
export interface ScaffoldDependencies {
  /** Filesystem port for writing project files */
  readonly filesystem: FilesystemPort;
  /** Absolute path to the templates directory */
  readonly templatesDir: string;
  /** The running SDK's own version; the generated project depends on exactly `<sdkVersion>`. */
  readonly sdkVersion: string;
  /**
   * The engine's checks of a site document (`checkExportConfig`, logo-only rules, a trial render); empty = valid.
   * Injected because the CLI entry may not import the render engine (boundary rules).
   */
  readonly checkDocument: (document: unknown) => readonly string[];
}

/**
 * Scaffold a new project from a validated template.
 *
 * Pipeline: load the template, validate it (schema, registry, the engine's checks), check the target directory is
 * empty, then write `site.json`, `package.json` and `.gitignore`. Any validation failure writes nothing.
 */
export async function scaffoldProject(config: ScaffoldConfig, deps: ScaffoldDependencies): Promise<ScaffoldResult> {
  const { targetDir, template, projectName } = config;
  const { filesystem, templatesDir } = deps;

  const templateFile = TEMPLATE_FILES[template];
  if (!templateFile) {
    return {
      ok: false,
      code: "TEMPLATE_NOT_FOUND",
      message: `Unknown template: "${template}". Available: ${Object.keys(TEMPLATE_FILES).join(", ")}.`,
    };
  }

  const templatePath = `${templatesDir}/${templateFile}`;
  if (!(await filesystem.exists(templatePath))) {
    return { ok: false, code: "TEMPLATE_NOT_FOUND", message: `Template file not found: ${templatePath}` };
  }

  let raw: string;
  let document: unknown;
  try {
    raw = await filesystem.readFile(templatePath);
    document = JSON.parse(raw);
  } catch (error) {
    return {
      ok: false,
      code: "TEMPLATE_VALIDATION_FAILED",
      message: `Failed to parse template: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  const errors: string[] = [];
  const parsed = SiteDocumentSchema.safeParse(document);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors.push(`[schema] ${issue.path.join(".")}: ${issue.message}`);
  } else {
    const result = validateTenantConfig(parsed.data.tenant, createRegistry(V1_COMPONENT_CONTRACTS));
    if (!result.valid) for (const e of result.errors) errors.push(`[${e.code}] ${e.path}: ${e.message}`);
    for (const message of deps.checkDocument(document)) errors.push(`[engine] ${message}`);
  }
  if (errors.length > 0) {
    return {
      ok: false,
      code: "TEMPLATE_VALIDATION_FAILED",
      message: `Template "${template}" failed validation with ${errors.length} error(s).`,
      validationErrors: errors,
    };
  }

  if (await filesystem.exists(targetDir)) {
    const entries = await filesystem.readDir(targetDir);
    if (entries.length > 0) {
      return { ok: false, code: "DIRECTORY_NOT_EMPTY", message: `Target directory is not empty: ${targetDir}` };
    }
  }

  const name = projectName ?? template;
  const files: ReadonlyArray<readonly [string, string]> = [
    ["site.json", raw],
    ["package.json", generatePackageJson(name, deps.sdkVersion)],
    [".gitignore", generateGitignore()],
  ];
  const filesCreated: string[] = [];
  try {
    await filesystem.ensureDir(targetDir);
    for (const [file, content] of files) {
      await filesystem.writeFile(`${targetDir}/${file}`, content);
      filesCreated.push(file);
    }
  } catch (error) {
    return {
      ok: false,
      code: "WRITE_FAILED",
      message: `Failed to write project files: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  return { ok: true, projectDir: targetDir, template, filesCreated };
}
