/**
 * Node Process Executor — production adapter using child_process.
 *
 * Architecture: private adapter, not re-exported from package.
 * Provides the real implementation of ProcessExecutor for production use.
 */
import { execFile, spawn } from "node:child_process";
import type {
  ProcessExecutor,
  ProcessResult,
  ProcessOptions,
  SpawnedProcess,
} from "../process-executor.js";

/** Timeout for spawn event (ms) */
const SPAWN_TIMEOUT_MS = 10_000;

/**
 * Production ProcessExecutor using Node.js child_process.
 * Implements exec (wait-for-completion) and spawn (long-running detached).
 * Never throws from exec — captures exit code and output streams.
 */
export class NodeProcessExecutor implements ProcessExecutor {
  async exec(command: string, options: ProcessOptions): Promise<ProcessResult> {
    return new Promise<ProcessResult>((resolve) => {
      // Split command into executable and arguments
      const parts = command.split(/\s+/);
      const executable = parts[0];
      const args = parts.slice(1);

      const child = execFile(
        executable,
        args,
        {
          cwd: options.cwd,
          env: { ...process.env, ...options.env },
          maxBuffer: 10 * 1024 * 1024, // 10MB
          shell: true,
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

  async spawn(command: string, options: ProcessOptions): Promise<SpawnedProcess> {
    const parts = command.split(/\s+/);
    const executable = parts[0];
    const args = parts.slice(1);

    const child = spawn(executable, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      detached: true,
      stdio: "ignore",
      shell: true,
    });

    // Wait for the spawn event (or error) with a timeout
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Spawn timed out after ${SPAWN_TIMEOUT_MS}ms: ${command}`));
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
      throw new Error(`Failed to spawn process: ${command}`);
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
      // Use negative PID to kill the entire process group (shell:true spawns
      // a shell that becomes process group leader with detached:true)
      process.kill(-pid, "SIGTERM");
      return true;
    } catch {
      // Fallback: try killing the shell PID directly
      try {
        process.kill(pid, "SIGTERM");
        return true;
      } catch {
        return false;
      }
    }
  }
}
