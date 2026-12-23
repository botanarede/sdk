/**
 * Operations module barrel — internal operational workflows.
 *
 * Architecture: operational modules are internal, not a public entry point.
 * These are SDK-adjacent tooling for build, preview, and workflows. Host deploy
 * adapters are not part of the SDK.
 */
export { buildSite, localRenderInput, siteProblems } from "./build-site.js";
export type { BuildDependencies } from "./build-site.js";

export type {
  BuildConfig,
  BuildResult,
  BuildSuccess,
  BuildFailure,
  BuildStage,
  BuildStageFailure,
  BuildFailureCode,
  ReleaseOutput,
  SiteEngine,
  SiteRenderInput,
  SiteRenderResult,
} from "./build-types.js";

export type {
  ProcessExecutor,
  ProcessCommand,
  ProcessResult,
  ProcessOptions,
  SpawnedProcess,
} from "./process-executor.js";

export type { FilesystemPort } from "./filesystem-port.js";

export { startPreview, stopPreview } from "./preview.js";
import { PREVIEW_TOKEN_ENV } from "./preview-types.js";
export { PREVIEW_TOKEN_ENV, PREVIEW_PROBE_PATH } from "./preview-types.js";
export type { PreviewDependencies } from "./preview.js";

export type {
  PreviewConfig,
  PreviewState,
  PreviewResult,
  PreviewAction,
  PreviewStarted,
  PreviewAlreadyRunning,
  PreviewStopped,
  PreviewStaleRemoved,
  PreviewNotRunning,
  PreviewStartFailed,
  PreviewStopFailed,
  PreviewStateUnreadable,
} from "./preview-types.js";

export { onboardTenant, updateTenant } from "./workflows.js";
export type { WorkflowDependencies } from "./workflows.js";

export type {
  OnboardConfig,
  UpdateConfig,
  OnboardResult,
  UpdateResult,
  OnboardStage,
  UpdateStage,
  WorkflowSuccess,
  WorkflowFailure,
  WorkflowStageFailure,
  WorkflowFailureCode,
} from "./workflow-types.js";

// Production adapters (Node.js; exported from this subpath only, not from the root entry)
export { NodeFilesystem } from "./adapters/node-filesystem.js";
export { NodeProcessExecutor } from "./adapters/node-process-executor.js";
export { NodeReleaseOutput } from "./adapters/node-release-output.js";
export { startStaticServer, runDevServer, DEV_HOST } from "./adapters/node-static-server.js";
export type { StaticServer, DevServerOptions } from "./adapters/node-static-server.js";
export { routeRequest, headersFor } from "./static-routing.js";
export type { StaticRoute } from "./static-routing.js";

/**
 * The preview token this process was started with (`startPreview` sets {@link PREVIEW_TOKEN_ENV} for the process it
 * spawns). Undefined when the process is not a managed preview.
 */
export function previewTokenFromEnvironment(): string | undefined {
  return process.env[PREVIEW_TOKEN_ENV] || undefined;
}
