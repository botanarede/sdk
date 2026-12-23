/**
 * Preview Operation — PID-managed local preview for configured sites.
 *
 * Architecture: process-isolated operations with PID management.
 * Testable through injected ports (ProcessExecutor, FilesystemPort).
 * Actionable reports, truthful state.
 *
 * Manages a single preview dev server per tenant via PID state files.
 * Detects already-running (verified or still starting) and stale processes; see `startPreview` for the exact rule.
 * Never throws — always resolves with a typed PreviewResult.
 */
import type { ProcessExecutor } from "./process-executor.js";
import type { FilesystemPort } from "./filesystem-port.js";
import type { PreviewConfig, PreviewState, PreviewResult } from "./preview-types.js";
import { PREVIEW_PROBE_PATH, PREVIEW_TOKEN_ENV } from "./preview-types.js";

/** Mode of the state file: the owner reads and writes it, nobody else. */
const STATE_FILE_MODE = 0o600;

/** How long `startPreview` and `stopPreview` wait for the port to answer its token (ms). */
const PROBE_TIMEOUT_MS = 2000;

/**
 * Time after `startedAt` during which a live PID that does not answer yet still counts as a preview that is starting,
 * so a second `start` does not orphan it (ms). Applies to `startPreview` only (shortcut: a fixed grace, not a
 * readiness handshake; upgrade when the server reports readiness to the state file).
 */
const STARTUP_GRACE_MS = 15_000;

/** True when `state` was written less than {@link STARTUP_GRACE_MS} before `now` (a future `startedAt` is not trusted). */
function isStarting(state: PreviewState, now: number): boolean {
  const age = now - Date.parse(state.startedAt);
  return age >= 0 && age < STARTUP_GRACE_MS;
}

/**
 * Ask 127.0.0.1:`port` for the preview token; null when nothing answers, or the answer is not a token.
 * The default of {@link PreviewDependencies.probeToken}.
 */
async function probePreviewToken(port: number): Promise<string | null> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}${PREVIEW_PROBE_PATH}`, {
      redirect: "manual",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const token = body !== null && typeof body === "object" ? (body as Record<string, unknown>).token : undefined;
    return typeof token === "string" ? token : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Preview Dependencies (injected for testability)
// ---------------------------------------------------------------------------

/**
 * Dependencies required by preview operations.
 * All injected to enable process-stub testing.
 */
export interface PreviewDependencies {
  /** Process executor for spawning/checking/killing dev server */
  readonly processExecutor: ProcessExecutor;
  /** Filesystem port for PID state file operations */
  readonly filesystem: FilesystemPort;
  /**
   * Reads the token the preview server answers on 127.0.0.1:`port`; null when nothing answers.
   * Defaults to an HTTP request to {@link PREVIEW_PROBE_PATH}; tests inject a stub.
   */
  readonly probeToken?: (port: number) => Promise<string | null>;
}

// ---------------------------------------------------------------------------
// Internal Utilities
// ---------------------------------------------------------------------------

/** Default dev server port */
const DEFAULT_PORT = 3000;

/** Regex for valid tenantId: lowercase alphanumeric with hyphens, 1-64 chars */
const TENANT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/;

/**
 * Validate tenantId format before using in path construction.
 * Returns true if the tenantId is safe to interpolate into paths.
 */
function isValidTenantId(tenantId: string): boolean {
  if (tenantId.length < 2) return tenantId.length === 1 && /^[a-z0-9]$/.test(tenantId);
  return TENANT_ID_PATTERN.test(tenantId);
}

/**
 * Compute the PID state file path for a given tenant.
 */
function stateFilePath(config: Pick<PreviewConfig, "stateDir" | "tenantId">): string {
  return `${config.stateDir}/preview-${config.tenantId}.json`;
}

/**
 * Try to parse a PreviewState from a JSON string.
 * Returns null if parsing fails or values are invalid.
 *
 * Validates:
 * - PID is a positive safe integer
 * - Port is 1-65535
 * - tenantId and startedAt are non-empty strings
 */
function parseState(json: string, expectedTenantId: string): PreviewState | null {
  try {
    const parsed: unknown = JSON.parse(json);
    if (
      parsed !== null &&
      typeof parsed === "object" &&
      "pid" in parsed &&
      "tenantId" in parsed &&
      "port" in parsed &&
      "startedAt" in parsed &&
      typeof (parsed as Record<string, unknown>).token === "string" &&
      ((parsed as Record<string, unknown>).token as string).length > 0 &&
      typeof (parsed as Record<string, unknown>).pid === "number" &&
      typeof (parsed as Record<string, unknown>).tenantId === "string" &&
      typeof (parsed as Record<string, unknown>).port === "number" &&
      typeof (parsed as Record<string, unknown>).startedAt === "string"
    ) {
      const pid = (parsed as Record<string, unknown>).pid as number;
      const port = (parsed as Record<string, unknown>).port as number;
      const tenantId = (parsed as Record<string, unknown>).tenantId as string;

      // Validate PID: must be a positive safe integer
      if (!Number.isSafeInteger(pid) || pid <= 0) return null;

      // Validate port: must be 1-65535
      if (!Number.isSafeInteger(port) || port < 1 || port > 65535) return null;

      // Validate tenantId matches expected
      if (tenantId !== expectedTenantId) return null;

      return parsed as PreviewState;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * True only when `state.pid` is alive AND `127.0.0.1:<state.port>` answers `state.token`. A live PID alone proves
 * nothing: the operating system reuses PIDs, and another server may hold the port. Used by `startPreview` and
 * `stopPreview` so both trust the same evidence.
 */
async function isVerifiedPreview(state: PreviewState, deps: PreviewDependencies): Promise<boolean> {
  if (!deps.processExecutor.isRunning(state.pid)) return false;
  return (await (deps.probeToken ?? probePreviewToken)(state.port)) === state.token;
}

/**
 * Signal the preview of `state` only when it is verified: probe, probe again, re-check liveness synchronously after
 * the last await, then signal with no await in between; refuse on any mismatch. This narrows the window in which the
 * preview could exit and its PID be reused between check and signal; it cannot close it (shortcut: no pidfd or
 * process-start-time check, upgrade when the platform offers a portable one).
 *
 * @returns `stale` when nothing was signalled because the preview is not verified, `killed`, or `kill-failed`.
 */
async function signalVerifiedPreview(
  state: PreviewState,
  deps: PreviewDependencies,
): Promise<"stale" | "killed" | "kill-failed"> {
  if (!(await isVerifiedPreview(state, deps))) return "stale";
  if (!(await isVerifiedPreview(state, deps))) return "stale";
  // Last check after the last await: liveness again, and the signal follows with nothing asynchronous in between.
  if (!deps.processExecutor.isRunning(state.pid)) return "stale";
  return deps.processExecutor.kill(state.pid) ? "killed" : "kill-failed";
}

// ---------------------------------------------------------------------------
// Public Preview Operations
// ---------------------------------------------------------------------------

/**
 * Start a preview dev server for the configured tenant.
 *
 * - If a managed process is already running (alive and its port answers the state's token), or was spawned less than
 *   15 s ago and is still starting, returns `already-running`.
 * - If a stale PID is found, or a live PID older than that whose port does not answer the token, removes the state
 *   and starts fresh; the unverified process is never signalled.
 * - Never creates a duplicate of a preview it can verify or that is still starting. A preview that is alive but no
 *   longer answers its token is treated as gone (shortcut: it is left running and untracked).
 * - If state file exists but cannot be read, returns `state-unreadable`.
 * - If state write fails after spawn, kills the process and returns `start-failed`.
 *
 * @param config - Preview configuration.
 * @param deps - Injected dependencies.
 * @returns PreviewResult — discriminated union reporting the action taken.
 */
export async function startPreview(config: PreviewConfig, deps: PreviewDependencies): Promise<PreviewResult> {
  const port = config.port ?? DEFAULT_PORT;
  const pidFile = stateFilePath(config);

  // Validate tenantId format before path operations
  if (!isValidTenantId(config.tenantId)) {
    return {
      action: "start-failed",
      tenantId: config.tenantId,
      message: `Invalid tenantId format: "${config.tenantId}"`,
    };
  }

  // Check for existing state
  let stateExists: boolean;
  try {
    stateExists = await deps.filesystem.exists(pidFile);
  } catch (error: unknown) {
    // Cannot determine if state file exists — cannot guarantee no duplicate
    const message = error instanceof Error ? error.message : "Filesystem check failed";
    return {
      action: "state-unreadable",
      tenantId: config.tenantId,
      message: `Cannot check state file: ${message}`,
    };
  }

  if (stateExists) {
    let json: string;
    try {
      json = await deps.filesystem.readFile(pidFile);
    } catch (error: unknown) {
      // State file exists but cannot be read — process may be alive
      const message = error instanceof Error ? error.message : "Read failed";
      return {
        action: "state-unreadable",
        tenantId: config.tenantId,
        message: `State file exists but cannot be read: ${message}`,
      };
    }

    const state = parseState(json, config.tenantId);

    if (state !== null) {
      // A live PID is the running preview when its port answers this state's token, or when it was spawned a moment
      // ago and may not listen yet (removing its state would orphan it and start a second one)
      if (
        (await isVerifiedPreview(state, deps)) ||
        (isStarting(state, Date.now()) && deps.processExecutor.isRunning(state.pid))
      ) {
        // Already running — do not create a duplicate
        return {
          action: "already-running",
          pid: state.pid,
          port: state.port,
          tenantId: config.tenantId,
        };
      }

      // Stale PID, or a PID that is alive but not this preview (reused, or the port is held by another server).
      // Remove the state file and continue to start fresh; the unrelated process is never signalled.
      try {
        await deps.filesystem.deleteFile(pidFile);
      } catch {
        // If we can't delete stale file, we still proceed (stale = not running)
      }
    } else {
      // Corrupted/invalid state file — remove it
      try {
        await deps.filesystem.deleteFile(pidFile);
      } catch {
        // Best-effort cleanup of corrupted file
      }
    }
  }

  // Start the preview process (the caller's command, no external framework)
  const command = config.command;

  const token = globalThis.crypto.randomUUID();
  const env: Record<string, string> = {
    ...(config.env ?? {}),
    TENANT_ID: config.tenantId,
    [PREVIEW_TOKEN_ENV]: token,
  };

  let pid: number;
  try {
    const spawned = await deps.processExecutor.spawn(command, {
      cwd: config.projectPath,
      env,
    });
    pid = spawned.pid;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to spawn preview process";
    return {
      action: "start-failed",
      tenantId: config.tenantId,
      message,
    };
  }

  // Write PID state — if this fails, kill the process (do not leave unmanaged)
  try {
    const state: PreviewState = {
      pid,
      tenantId: config.tenantId,
      port,
      startedAt: new Date().toISOString(),
      token,
    };

    await deps.filesystem.ensureDir(config.stateDir);
    await deps.filesystem.writeFile(pidFile, JSON.stringify(state, null, 2), { mode: STATE_FILE_MODE });
  } catch (error: unknown) {
    // State write failed — kill the spawned process to avoid unmanaged duplicate
    deps.processExecutor.kill(pid);
    const message = error instanceof Error ? error.message : "State write failed";
    return {
      action: "start-failed",
      tenantId: config.tenantId,
      message: `Process spawned but state write failed (process killed): ${message}`,
    };
  }

  return {
    action: "started",
    pid,
    port,
    tenantId: config.tenantId,
  };
}

/**
 * Stop a running preview dev server for the configured tenant.
 *
 * - If the process is running and its port answers the state's token, kills it and removes state.
 * - If the PID is stale, or its port does not answer the token (the PID may belong to another process now),
 *   removes state, kills nothing, and reports `stale-removed`.
 * - If no state exists, reports `not-running`.
 * - If filesystem operations fail, returns `stop-failed`.
 * - Only reports `stopped` when kill succeeds.
 *
 * @param config - Preview configuration (same shape, only tenantId and stateDir needed).
 * @param deps - Injected dependencies.
 * @returns PreviewResult — discriminated union reporting the action taken.
 */
export async function stopPreview(
  config: Omit<PreviewConfig, "command">,
  deps: PreviewDependencies,
): Promise<PreviewResult> {
  const pidFile = stateFilePath(config);

  // Validate tenantId format
  if (!isValidTenantId(config.tenantId)) {
    return {
      action: "stop-failed",
      tenantId: config.tenantId,
      message: `Invalid tenantId format: "${config.tenantId}"`,
    };
  }

  // Check for existing state
  let stateExists: boolean;
  try {
    stateExists = await deps.filesystem.exists(pidFile);
  } catch (error: unknown) {
    // Cannot check state — process may still be alive, report failure
    const message = error instanceof Error ? error.message : "Filesystem check failed";
    return {
      action: "stop-failed",
      tenantId: config.tenantId,
      message: `Cannot check state file: ${message}`,
    };
  }

  if (!stateExists) {
    return {
      action: "not-running",
      tenantId: config.tenantId,
    };
  }

  let json: string;
  try {
    json = await deps.filesystem.readFile(pidFile);
  } catch (error: unknown) {
    // State file exists but cannot be read — process may still be alive
    const message = error instanceof Error ? error.message : "Read failed";
    return {
      action: "stop-failed",
      tenantId: config.tenantId,
      message: `State file exists but cannot be read: ${message}`,
    };
  }

  const state = parseState(json, config.tenantId);

  if (state === null) {
    // Corrupted state file — remove and report not-running
    try {
      await deps.filesystem.deleteFile(pidFile);
    } catch {
      // Best-effort cleanup
    }
    return {
      action: "not-running",
      tenantId: config.tenantId,
    };
  }

  // Signal the PID only when it is alive and its port answers this preview's token (it may be a reused PID).
  const outcome = await signalVerifiedPreview(state, deps);

  if (outcome === "stale") {
    // Dead PID, or a live one that is not this preview: remove the state, nothing was signalled
    try {
      await deps.filesystem.deleteFile(pidFile);
    } catch {
      // Best-effort cleanup
    }
    return {
      action: "stale-removed",
      pid: state.pid,
      tenantId: config.tenantId,
    };
  }

  if (outcome === "kill-failed") {
    return {
      action: "stop-failed",
      tenantId: config.tenantId,
      message: `Failed to kill process ${state.pid}`,
    };
  }

  // Remove state file (best-effort — kill already succeeded)
  try {
    await deps.filesystem.deleteFile(pidFile);
  } catch {
    // Best-effort cleanup — process is already killed
  }

  return {
    action: "stopped",
    pid: state.pid,
    tenantId: config.tenantId,
  };
}
