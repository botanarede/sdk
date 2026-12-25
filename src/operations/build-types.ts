/**
 * Build Types — contracts for the local static build.
 *
 * Architecture: the local build runs the SDK engine in-process; no external framework or
 * hosting-provider process. Actionable failures with truthful completion.
 *
 * The engine is injected (`SiteEngine`) because `/operations` may not import the render entry (boundary rules);
 * the CLI wires the package's own `/react/render/engine` and `/react/render/engine-assets`.
 */
import type { ReleaseFile, ReleaseManifest } from "../contracts/render/release-manifest.js";
import type { RenderProblem } from "../contracts/render/render-problem.js";

/** Ordered stages of the local build. */
export type BuildStage = "read" | "render" | "write";

/** The engine input the local build sends (the subset of the engine's `RenderInput` it uses). */
export interface SiteRenderInput {
  readonly document: unknown;
  readonly identity: {
    readonly tenantId: string;
    readonly revision: number;
    readonly configRevision: string;
    readonly kind: "full" | "logo-only";
  };
  readonly builtAt: string;
  readonly data: {
    readonly dataRevision: number;
    readonly publicTables: readonly string[];
    readonly bindings: Readonly<Record<string, never>>;
  };
  readonly engine: unknown;
  readonly standalone: true;
  /** Path prefix the release is served under; absent at `/`. */
  readonly basePath?: string;
}

export type SiteRenderResult =
  | { readonly ok: true; readonly files: readonly ReleaseFile[]; readonly manifest: ReleaseManifest }
  | { readonly ok: false; readonly problems: readonly RenderProblem[] };

/** The package's render engine and its assets, as the CLI loads them. Pure functions only. */
export interface SiteEngine {
  render(input: SiteRenderInput): SiteRenderResult;
  /** `ENGINE_ASSETS` of the same package build. */
  readonly assets: unknown;
  canonicalJson(value: unknown): string;
  sha256Hex(text: string): string;
  logoOnlyProblems(document: unknown): string[];
}

/** Replaces a whole output folder with a release: written aside first, then swapped in (no partial folder). */
export interface ReleaseOutput {
  replace(outputPath: string, files: readonly { readonly path: string; readonly content: Uint8Array }[]): Promise<void>;
}

/** Configuration of a local build. */
export interface BuildConfig {
  /** Absolute path to the project root. */
  readonly projectPath: string;
  /** Absolute path to the site document (default `<projectPath>/site.json`). */
  readonly documentPath?: string;
  /** Absolute path to the output folder (replaced as a whole on success, untouched on failure). */
  readonly outputPath: string;
  /** ISO UTC time of the release (default: now). A fixed value gives byte-identical output. */
  readonly builtAt?: string;
  /** Path prefix the release is served under (for example `/<repo>/`); absent at `/`. */
  readonly basePath?: string;
}

export type BuildFailureCode =
  "INVALID_BUILD_CONFIGURATION" | "DOCUMENT_NOT_FOUND" | "INVALID_DOCUMENT" | "RENDER_FAILED" | "WRITE_FAILED";

/** Context of a failed stage; `problems` holds the engine's problems (`code: message`). */
export interface BuildStageFailure {
  readonly stage: BuildStage;
  readonly code: BuildFailureCode;
  readonly message: string;
  readonly problems?: readonly string[];
}

/** Successful build: only returned once the output folder holds the whole release. */
export interface BuildSuccess {
  readonly ok: true;
  readonly tenantId: string;
  readonly outputPath: string;
  /** Number of release files written, `cms-release.json` included. */
  readonly files: number;
  readonly releaseId: string;
}

export interface BuildFailure {
  readonly ok: false;
  readonly failure: BuildStageFailure;
}

export type BuildResult = BuildSuccess | BuildFailure;
