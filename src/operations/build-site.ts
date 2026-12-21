/**
 * Build Operation — the local static build of a site document.
 *
 * Architecture: the SDK engine renders in-process; no external framework, no hosting provider, no
 * network, no credential. Actionable failures, truthful completion.
 *
 * Pipeline: read `site.json` → render a standalone release → replace the output folder. Stops at the first failing
 * stage; on failure the output folder is not changed.
 */
import type { FilesystemPort } from "./filesystem-port.js";
import type { BuildConfig, BuildResult, ReleaseOutput, SiteEngine, SiteRenderInput } from "./build-types.js";

export interface BuildDependencies {
  /** Reads the site document. */
  readonly filesystem: FilesystemPort;
  /** Writes the release folder. */
  readonly output: ReleaseOutput;
  /** The package's render engine and assets. */
  readonly engine: SiteEngine;
}

/** Build time of {@link siteProblems}' trial render (any fixed value: it never reaches a file). */
const TRIAL_BUILT_AT = "2000-01-01T00:00:00.000Z";

/**
 * The identity of a local release: tenant from the document, revision 1, the configuration revision as the SHA-256
 * of the canonical document, kind `logo-only` when the document meets the logo-only rules, otherwise `full`.
 */
export function localRenderInput(
  document: unknown,
  builtAt: string,
  engine: SiteEngine,
  basePath?: string,
): SiteRenderInput {
  const tenantId = (document as { tenant?: { tenantId?: unknown } } | null)?.tenant?.tenantId;
  return {
    document,
    identity: {
      tenantId: typeof tenantId === "string" ? tenantId : "",
      revision: 1,
      configRevision: engine.sha256Hex(engine.canonicalJson(document)),
      kind: engine.logoOnlyProblems(document).length === 0 ? "logo-only" : "full",
    },
    builtAt,
    data: { dataRevision: 0, publicTables: [], bindings: {} },
    engine: engine.assets,
    standalone: true,
    ...(basePath !== undefined ? { basePath } : {}),
  };
}

/** The engine's problems for a site document (`code: message`), from a trial render; empty = it builds. */
export function siteProblems(document: unknown, engine: SiteEngine): string[] {
  const result = engine.render(localRenderInput(document, TRIAL_BUILT_AT, engine));
  return result.ok ? [] : result.problems.map((p) => `${p.code}${p.path ? ` (${p.path})` : ""}: ${p.message}`);
}

/** Build a site document into a static release folder. Never throws; resolves with a typed result. */
export async function buildSite(config: BuildConfig, deps: BuildDependencies): Promise<BuildResult> {
  if (!config.projectPath?.startsWith("/") || !config.outputPath?.startsWith("/")) {
    return {
      ok: false,
      failure: {
        stage: "read",
        code: "INVALID_BUILD_CONFIGURATION",
        message: "projectPath and outputPath must be absolute paths",
      },
    };
  }
  const documentPath = config.documentPath ?? `${config.projectPath}/site.json`;

  let document: unknown;
  try {
    if (!(await deps.filesystem.exists(documentPath))) {
      return {
        ok: false,
        failure: { stage: "read", code: "DOCUMENT_NOT_FOUND", message: `No site document at ${documentPath}` },
      };
    }
    document = JSON.parse(await deps.filesystem.readFile(documentPath));
  } catch {
    return {
      ok: false,
      failure: {
        stage: "read",
        code: "INVALID_DOCUMENT",
        message: `The site document is not valid JSON: ${documentPath}`,
      },
    };
  }

  const builtAt = config.builtAt ?? new Date().toISOString();
  const input = localRenderInput(document, builtAt, deps.engine, config.basePath);
  const result = deps.engine.render(input);
  if (!result.ok) {
    return {
      ok: false,
      failure: {
        stage: "render",
        code: "RENDER_FAILED",
        message: `The engine reported ${result.problems.length} problem(s)`,
        problems: result.problems.map((p) => `${p.code}${p.path ? ` (${p.path})` : ""}: ${p.message}`),
      },
    };
  }

  try {
    await deps.output.replace(config.outputPath, result.files);
  } catch (error) {
    return {
      ok: false,
      failure: {
        stage: "write",
        code: "WRITE_FAILED",
        message: `Failed to write the release: ${error instanceof Error ? error.message : String(error)}`,
      },
    };
  }
  return {
    ok: true,
    tenantId: input.identity.tenantId,
    outputPath: config.outputPath,
    files: result.files.length,
    releaseId: result.manifest.release.id,
  };
}
