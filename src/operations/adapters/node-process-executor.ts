/**
 * Node Process Executor — production adapter using child_process.
 *
 * Architecture: Node.js adapter, exported from the `/operations` subpath only (not from the root entry).
 * Provides the real implementation of ProcessExecutor for production use.
 *
 * No shell is involved: a command is an argv array, and every element reaches the process as one argument, so
 * `$(...)`, `;`, quotes and spaces in an argument are literal text.
 */
import { execFile, spawn } from "node:child_process";
import type {
  ProcessExecutor,
  ProcessResult,
  ProcessOptions,
  ProcessCommand,
  SpawnedProcess,
} from "../process-executor.js";

/** Timeout for spawn event (ms) */
const SPAWN_TIMEOUT_MS = 10_000;

/**
 * Split a command into the executable and its arguments.
 * An array is used as is; a string (deprecated) is split on whitespace, with no quoting and no shell.
 */
function toArgv(command: ProcessCommand): readonly [string, ...string[]] {
  const parts = typeof command === "string" ? command.trim().split(/\s+/) : command;
  const [executable, ...args] = parts;
  if (!executable) throw new Error("Empty command");
  return [executable, ...args];
}

/**
 * Production ProcessExecutor using Node.js child_process.
 * Implements exec (wait-for-completion) and spawn (long-running detached).
 * Never throws from exec — captures exit code and output streams.
 */
export class NodeProcessExecutor implements ProcessExecutor {
  async exec(command: ProcessCommand, options: ProcessOptions): Promise<ProcessResult> {
    let argv: readonly [string, ...string[]];
    try {
      argv = toArgv(command);
    } catch (error) {
      return { exitCode: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
    }
    const [executable, ...args] = argv;

    return new Promise<ProcessResult>((resolve) => {
      const child = execFile(
        executable,
        args,
        {
          cwd: options.cwd,
          env: { ...process.env, ...options.env },
          maxBuffer: 10 * 1024 * 1024, // 10MB
        },
        (error, stdout, stderr) => {
          if (error && "code" in error && typeof error.code === "number") {
            resolve({
              exitCode: error.code,
              stdout: stdout ?? "",
              stderr: stderr ?? "",
            });
            return;
          }

          if (error) {
            // Process failed to spawn or was killed
            resolve({
              exitCode: error.killed ? 137 : 1,
              stdout: stdout ?? "",
              stderr: stderr ?? error.message,
            });
            return;
          }

          resolve({
            exitCode: child.exitCode ?? 0,
            stdout: stdout ?? "",
            stderr: stderr ?? "",
          });
        },
      );
    });
  }

  async spawn(command: ProcessCommand, options: ProcessOptions): Promise<SpawnedProcess> {
    const [executable, ...args] = toArgv(command);
    const label = [executable, ...args].join(" ");

    const child = spawn(executable, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      detached: true,
      stdio: "ignore",
    });

    // Wait for the spawn event (or error) with a timeout
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Spawn timed out after ${SPAWN_TIMEOUT_MS}ms: ${label}`));
      }, SPAWN_TIMEOUT_MS);

      child.on("spawn", () => {
        clearTimeout(timer);
        resolve();
      });

      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    // Unref so the parent process can exit independently
    child.unref();

    if (child.pid === undefined) {
      throw new Error(`Failed to spawn process: ${label}`);
    }

    return { pid: child.pid };
  }

  isRunning(pid: number): boolean {
    try {
      // signal 0 tests whether the process exists without sending a signal
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  kill(pid: number): boolean {
    try {
      // Use negative PID to kill the entire process group (detached: true makes the child its group leader,
      // so grandchildren it started go with it)
      process.kill(-pid, "SIGTERM");
      return true;
    } catch {
      // Fallback: try killing the process directly
      try {
        process.kill(pid, "SIGTERM");
        return true;
      } catch {
        return false;
      }
    }
  }
}
