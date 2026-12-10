/**
 * Process Executor — abstraction for spawning child processes.
 *
 * Architecture: process-isolated operations.
 * Local testability through process stubs.
 *
 * The build module depends on this interface rather than calling child_process
 * directly, enabling deterministic process-stub tests without network or
 * filesystem side effects.
 */

/**
 * Result of executing a child process.
 */
export interface ProcessResult {
  /** Exit code of the process (0 = success) */
  readonly exitCode: number;
  /** Captured stdout */
  readonly stdout: string;
  /** Captured stderr */
  readonly stderr: string;
}

/**
 * Options for spawning a process.
 */
export interface ProcessOptions {
  /** Working directory for the process */
  readonly cwd: string;
  /** Environment variables (merged with process.env) */
  readonly env?: Readonly<Record<string, string>>;
}

/**
 * Result of spawning a long-running process.
 */
export interface SpawnedProcess {
  /** Process ID of the spawned process */
  readonly pid: number;
}

/**
 * Abstraction over child_process.exec/spawn for testability.
 * Implementations may use real processes or stubs.
 */
export interface ProcessExecutor {
  /**
   * Execute a command and wait for completion.
   * Never throws — returns the exit code and captured output.
   */
  exec(command: string, options: ProcessOptions): Promise<ProcessResult>;

  /**
   * Spawn a long-running process (detached, not waited on).
   * Used for dev servers and similar background processes.
   * Throws if the process fails to spawn.
   */
  spawn(command: string, options: ProcessOptions): Promise<SpawnedProcess>;

  /**
   * Check whether a process with the given PID is currently running.
   */
  isRunning(pid: number): boolean;

  /**
   * Send a termination signal to a process.
   * Returns true if signal was sent, false if process was not found.
   */
  kill(pid: number): boolean;
}
