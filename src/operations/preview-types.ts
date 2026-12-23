/**
 * Preview Types — contracts for the PID-managed preview operation.
 *
 * Architecture: process-isolated operations with PID management.
 * Actionable operational reports with truthful state.
 *
 * Preview operations return typed discriminated results; they never throw
 * for expected states (already-running, stale PID, not-running).
 */
import type { ProcessCommand } from "./process-executor.js";

// ---------------------------------------------------------------------------
// Preview Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration for starting a local preview of a configured site.
 */
export interface PreviewConfig {
  /** The tenant identifier to preview */
  readonly tenantId: string;
  /** Absolute path to the project root */
  readonly projectPath: string;
  /**
   * The preview process, started detached (the CLI's own loopback static server; no external framework): an argv
   * array, run without a shell. A string is deprecated: it is split on whitespace (see `ProcessCommand`).
   */
  readonly command: ProcessCommand;
  /** Port for the development server (default: 3000) */
  readonly port?: number;
  /** Environment variables to pass to the dev server */
  readonly env?: Readonly<Record<string, string>>;
  /** Absolute path to the directory where PID state is stored */
  readonly stateDir: string;
}

// ---------------------------------------------------------------------------
// Preview State
// ---------------------------------------------------------------------------

/**
 * PID state recorded when a preview process is started.
 * Stored as JSON in the state directory.
 */
export interface PreviewState {
  /** Process ID of the managed dev server */
  readonly pid: number;
  /** The tenant this preview is serving */
  readonly tenantId: string;
  /** Port the server is listening on */
  readonly port: number;
  /** Timestamp when the preview was started (ISO string) */
  readonly startedAt: string;
  /**
   * Random token given to the preview process (environment variable {@link PREVIEW_TOKEN_ENV}); the process
   * answers it on {@link PREVIEW_PROBE_PATH}. `stopPreview` signals the recorded PID only after the port returns
   * this token, so a PID reused by an unrelated process is never killed.
   */
  readonly token: string;
}

/** Environment variable that carries the preview token into the preview process. */
export const PREVIEW_TOKEN_ENV = "BOTANAREDE_PREVIEW_TOKEN";

/** Path on which the preview server answers `{"token": "<token>"}` (a path of the SDK, never a site page). */
export const PREVIEW_PROBE_PATH = "/.botanarede/preview";

// ---------------------------------------------------------------------------
// Preview Results
// ---------------------------------------------------------------------------

/**
 * Successful preview start — a new dev server was launched.
 */
export interface PreviewStarted {
  readonly action: "started";
  readonly pid: number;
  readonly port: number;
  readonly tenantId: string;
}

/**
 * Preview was already running — no duplicate created.
 */
export interface PreviewAlreadyRunning {
  readonly action: "already-running";
  readonly pid: number;
  readonly port: number;
  readonly tenantId: string;
}

/**
 * Preview process was successfully stopped.
 */
export interface PreviewStopped {
  readonly action: "stopped";
  readonly pid: number;
  readonly tenantId: string;
}

/**
 * Stale PID was detected and removed.
 */
export interface PreviewStaleRemoved {
  readonly action: "stale-removed";
  readonly pid: number;
  readonly tenantId: string;
}

/**
 * No preview was running (nothing to stop).
 */
export interface PreviewNotRunning {
  readonly action: "not-running";
  readonly tenantId: string;
}

/**
 * Preview operation failed to start the process.
 */
export interface PreviewStartFailed {
  readonly action: "start-failed";
  readonly tenantId: string;
  readonly message: string;
}

/**
 * Stop operation failed due to filesystem or process errors.
 */
export interface PreviewStopFailed {
  readonly action: "stop-failed";
  readonly tenantId: string;
  readonly message: string;
}

/**
 * State file exists but cannot be read — process may still be alive.
 */
export interface PreviewStateUnreadable {
  readonly action: "state-unreadable";
  readonly tenantId: string;
  readonly message: string;
}

/**
 * Discriminated union for preview operation results.
 */
export type PreviewResult =
  | PreviewStarted
  | PreviewAlreadyRunning
  | PreviewStopped
  | PreviewStaleRemoved
  | PreviewNotRunning
  | PreviewStartFailed
  | PreviewStopFailed
  | PreviewStateUnreadable;

/**
 * Actions that a preview operation reports.
 * Derived from PreviewResult to stay in sync automatically.
 */
export type PreviewAction = PreviewResult["action"];
