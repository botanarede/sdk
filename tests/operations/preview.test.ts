/**
 * Preview operation process-stub tests.
 *
 * Architecture: operational modules tested with process stubs.
 * Local testability through injected ports.
 *
 * Tests cover PID-managed preview start/stop, duplicate detection,
 * stale PID cleanup, and all edge cases.
 */
import { describe, expect, it } from "vitest";
import { startPreview, stopPreview } from "../../src/operations/preview.js";
import { PREVIEW_TOKEN_ENV } from "../../src/operations/preview-types.js";
import type { PreviewDependencies } from "../../src/operations/preview.js";
import type { PreviewConfig, PreviewState } from "../../src/operations/preview-types.js";
import type { ProcessCommand, ProcessExecutor } from "../../src/operations/process-executor.js";
import type { FilesystemPort } from "../../src/operations/filesystem-port.js";

// ---------------------------------------------------------------------------
// Stub Implementations
// ---------------------------------------------------------------------------

class StubProcessExecutor implements ProcessExecutor {
  public calls: Array<{ command: ProcessCommand; cwd: string; env?: Record<string, string> }> = [];
  private nextPid = 1000;
  private runningPids: Set<number> = new Set();
  public shouldThrowOnSpawn: Error | null = null;

  async exec(command: ProcessCommand, options: { cwd: string; env?: Record<string, string> }) {
    this.calls.push({ command, cwd: options.cwd, env: options.env as Record<string, string> | undefined });
    return { exitCode: 0, stdout: "", stderr: "" };
  }

  async spawn(
    command: ProcessCommand,
    options: { cwd: string; env?: Record<string, string> },
  ): Promise<{ pid: number }> {
    this.calls.push({ command, cwd: options.cwd, env: options.env as Record<string, string> | undefined });
    if (this.shouldThrowOnSpawn) {
      throw this.shouldThrowOnSpawn;
    }
    const pid = this.nextPid++;
    this.runningPids.add(pid);
    return { pid };
  }

  isRunning(pid: number): boolean {
    return this.runningPids.has(pid);
  }

  kill(pid: number): boolean {
    if (this.runningPids.has(pid)) {
      this.runningPids.delete(pid);
      return true;
    }
    return false;
  }

  addRunning(pid: number): void {
    this.runningPids.add(pid);
  }
}

class StubFilesystem implements FilesystemPort {
  public files: Map<string, string> = new Map();
  public existingPaths: Set<string> = new Set();
  public createdDirs: string[] = [];

  async exists(path: string): Promise<boolean> {
    return this.existingPaths.has(path) || this.files.has(path);
  }

  async copyFile(_source: string, _destination: string): Promise<void> {}

  async ensureDir(path: string): Promise<void> {
    this.createdDirs.push(path);
  }

  async readFile(path: string): Promise<string> {
    const content = this.files.get(path);
    if (content === undefined) {
      throw new Error(`File not found: ${path}`);
    }
    return content;
  }

  public modes: Map<string, number | undefined> = new Map();

  async writeFile(path: string, content: string, options?: { readonly mode?: number }): Promise<void> {
    this.files.set(path, content);
    this.modes.set(path, options?.mode);
  }

  async deleteFile(path: string): Promise<void> {
    this.files.delete(path);
  }

  async readDir(_path: string): Promise<string[]> {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TOKEN = "token-of-the-running-preview";

function createPreviewConfig(overrides: Partial<PreviewConfig> = {}): PreviewConfig {
  return {
    tenantId: "test-tenant",
    projectPath: "/project",
    command: 'node "/sdk/cli/bin/botanarede.mjs" serve --port 3000',
    stateDir: "/state",
    port: 3000,
    ...overrides,
  };
}

function createDeps(): {
  deps: PreviewDependencies;
  processExecutor: StubProcessExecutor;
  filesystem: StubFilesystem;
} {
  const processExecutor = new StubProcessExecutor();
  const filesystem = new StubFilesystem();
  return {
    // The preview server of every state in these tests answers TOKEN.
    deps: { processExecutor, filesystem, probeToken: async () => TOKEN },
    processExecutor,
    filesystem,
  };
}

function stateFilePath(config: PreviewConfig): string {
  return `${config.stateDir}/preview-${config.tenantId}.json`;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("Preview Operations", () => {
  describe("startPreview", () => {
    it("starts a new preview and writes PID state", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig();

      const result = await startPreview(config, deps);

      expect(result.action).toBe("started");
      if (result.action === "started") {
        expect(result.pid).toBeGreaterThan(0);
        expect(result.port).toBe(3000);
        expect(result.tenantId).toBe("test-tenant");
      }

      // Verify PID state was written
      const pidFile = stateFilePath(config);
      expect(filesystem.files.has(pidFile)).toBe(true);
      const state: PreviewState = JSON.parse(filesystem.files.get(pidFile)!);
      expect(state.tenantId).toBe("test-tenant");
      expect(state.port).toBe(3000);
      expect(typeof state.pid).toBe("number");
      expect(state.startedAt).toBeDefined();
    });

    it("uses default port 3000 when not specified", async () => {
      const { deps } = createDeps();
      const config = createPreviewConfig({ port: undefined });

      const result = await startPreview(config, deps);

      expect(result.action).toBe("started");
      if (result.action === "started") {
        expect(result.port).toBe(3000);
      }
    });

    it("uses specified port", async () => {
      const { deps } = createDeps();
      const config = createPreviewConfig({ port: 4200 });

      const result = await startPreview(config, deps);

      expect(result.action).toBe("started");
      if (result.action === "started") {
        expect(result.port).toBe(4200);
      }
    });

    it("passes TENANT_ID environment variable to the spawned process", async () => {
      const { deps, processExecutor } = createDeps();
      const config = createPreviewConfig({ env: { EXTRA: "value" } });

      await startPreview(config, deps);

      expect(processExecutor.calls.length).toBe(1);
      expect(processExecutor.calls[0].env).toMatchObject({
        TENANT_ID: "test-tenant",
        EXTRA: "value",
      });
    });

    it("spawns the caller's command, never an external framework", async () => {
      const { deps, processExecutor } = createDeps();
      const config = createPreviewConfig({
        port: 4200,
        command: 'node "/sdk/cli/bin/botanarede.mjs" serve --port 4200',
      });

      await startPreview(config, deps);

      expect(processExecutor.calls[0].command).toBe('node "/sdk/cli/bin/botanarede.mjs" serve --port 4200');
      expect(processExecutor.calls[0].cwd).toBe("/project");
    });

    it("hands an argv command to the executor unchanged", async () => {
      const { deps, processExecutor } = createDeps();
      const command = ["/opt/my node/bin/node", "/sdk/cli/bin/botanarede.mjs", "serve", "--port", "4200"];

      await startPreview(createPreviewConfig({ port: 4200, command }), deps);

      expect(processExecutor.calls[0].command).toEqual(command);
    });

    it("detects already-running process and does not create a duplicate", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();

      // Simulate existing state with a running process
      const existingPid = 5555;
      processExecutor.addRunning(existingPid);
      const state: PreviewState = {
        pid: existingPid,
        tenantId: "test-tenant",
        port: 3000,
        startedAt: "2026-01-01T00:00:00Z",
        token: TOKEN,
      };
      filesystem.files.set(stateFilePath(config), JSON.stringify(state));

      const result = await startPreview(config, deps);

      expect(result.action).toBe("already-running");
      if (result.action === "already-running") {
        expect(result.pid).toBe(existingPid);
        expect(result.port).toBe(3000);
        expect(result.tenantId).toBe("test-tenant");
      }

      // No spawn call should have been made
      expect(processExecutor.calls.length).toBe(0);
    });

    it("removes stale PID and starts fresh", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig();

      // Simulate existing state with a dead process (not in running set)
      const state: PreviewState = {
        pid: 6666,
        tenantId: "test-tenant",
        port: 3000,
        startedAt: "2026-01-01T00:00:00Z",
        token: TOKEN,
      };
      filesystem.files.set(stateFilePath(config), JSON.stringify(state));

      const result = await startPreview(config, deps);

      // Should have started a new process
      expect(result.action).toBe("started");
      if (result.action === "started") {
        expect(result.pid).not.toBe(6666); // new PID
      }
    });

    it("removes corrupted state file and starts fresh", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig();

      // Write invalid JSON as state
      filesystem.files.set(stateFilePath(config), "not valid json{{{");

      const result = await startPreview(config, deps);

      expect(result.action).toBe("started");
    });

    it("returns start-failed when spawn throws", async () => {
      const { deps, processExecutor } = createDeps();
      processExecutor.shouldThrowOnSpawn = new Error("Cannot spawn");
      const config = createPreviewConfig();

      const result = await startPreview(config, deps);

      expect(result.action).toBe("start-failed");
      if (result.action === "start-failed") {
        expect(result.message).toContain("Cannot spawn");
        expect(result.tenantId).toBe("test-tenant");
      }
    });

    it("rejects invalid tenantId with start-failed", async () => {
      const { deps } = createDeps();
      const config = createPreviewConfig({ tenantId: "../etc/passwd" });

      const result = await startPreview(config, deps);

      expect(result.action).toBe("start-failed");
      if (result.action === "start-failed") {
        expect(result.message).toContain("Invalid tenantId");
      }
    });

    it("treats state with invalid PID as corrupted and starts fresh", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig();

      // State with zero PID (invalid)
      const badState = JSON.stringify({
        pid: 0,
        tenantId: "test-tenant",
        port: 3000,
        startedAt: "2026-01-01T00:00:00Z",
        token: TOKEN,
      });
      filesystem.files.set(stateFilePath(config), badState);

      const result = await startPreview(config, deps);

      expect(result.action).toBe("started");
    });

    it("treats state with mismatched tenantId as corrupted and starts fresh", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig();

      // State with wrong tenantId
      const badState = JSON.stringify({
        pid: 1234,
        tenantId: "different-tenant",
        port: 3000,
        startedAt: "2026-01-01T00:00:00Z",
        token: TOKEN,
      });
      filesystem.files.set(stateFilePath(config), badState);

      const result = await startPreview(config, deps);

      expect(result.action).toBe("started");
    });

    it("treats state with invalid port as corrupted and starts fresh", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig();

      // State with port out of range
      const badState = JSON.stringify({
        pid: 1234,
        tenantId: "test-tenant",
        port: 99999,
        startedAt: "2026-01-01T00:00:00Z",
        token: TOKEN,
      });
      filesystem.files.set(stateFilePath(config), badState);

      const result = await startPreview(config, deps);

      expect(result.action).toBe("started");
    });

    it("ensures the state directory exists before writing", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig({ stateDir: "/custom/state/dir" });

      await startPreview(config, deps);

      expect(filesystem.createdDirs).toContain("/custom/state/dir");
    });
  });

  describe("preview token", () => {
    it("gives the process a random token and records it in a state file of mode 0600", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();

      await startPreview(config, deps);
      const second = createDeps();
      await startPreview(config, second.deps);

      const state: PreviewState = JSON.parse(filesystem.files.get(stateFilePath(config))!);
      expect(state.token.length).toBeGreaterThanOrEqual(32);
      expect(processExecutor.calls[0].env?.[PREVIEW_TOKEN_ENV]).toBe(state.token);
      expect(filesystem.modes.get(stateFilePath(config))).toBe(0o600);
      const other: PreviewState = JSON.parse(second.filesystem.files.get(stateFilePath(config))!);
      expect(other.token).not.toBe(state.token);
    });

    it("never overrides the token with a caller's environment", async () => {
      const { deps, processExecutor } = createDeps();

      await startPreview(createPreviewConfig({ env: { [PREVIEW_TOKEN_ENV]: "forged" } }), deps);

      expect(processExecutor.calls[0].env?.[PREVIEW_TOKEN_ENV]).not.toBe("forged");
    });
  });

  describe("startPreview verifies the token of a live PID", () => {
    const liveState = (pid: number): PreviewState => ({
      pid,
      tenantId: "test-tenant",
      port: 3456,
      startedAt: "2026-01-01T00:00:00Z",
      token: TOKEN,
    });

    it.each([
      ["reused PID, nothing listens on the port", async () => null],
      ["foreign server on the port", async () => "someone-else"],
    ])("treats a live PID as stale (%s): spawns fresh and signals nothing", async (_name, probeToken) => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      processExecutor.addRunning(4242);
      filesystem.files.set(stateFilePath(config), JSON.stringify(liveState(4242)));
      let killed = 0;
      const kill = processExecutor.kill.bind(processExecutor);
      processExecutor.kill = (pid: number) => (killed++, kill(pid));

      const result = await startPreview(config, { ...deps, probeToken });

      expect(result.action).toBe("started");
      expect(killed).toBe(0);
      expect(processExecutor.isRunning(4242)).toBe(true);
      const written: PreviewState = JSON.parse(filesystem.files.get(stateFilePath(config))!);
      expect(written.pid).not.toBe(4242);
      expect(written.token).not.toBe(TOKEN);
    });

    it("does not orphan a live preview that was spawned a moment ago and does not listen yet", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      processExecutor.addRunning(4242);
      const starting = { ...liveState(4242), startedAt: new Date(Date.now() - 1000).toISOString() };
      filesystem.files.set(stateFilePath(config), JSON.stringify(starting));

      const result = await startPreview(config, { ...deps, probeToken: async () => null });

      expect(result).toEqual({ action: "already-running", pid: 4242, port: 3456, tenantId: "test-tenant" });
      expect(processExecutor.calls.length).toBe(0);
      expect(filesystem.files.has(stateFilePath(config))).toBe(true);
    });

    it("does not give a fresh state to a dead PID or a future startedAt", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      const fresh = new Date().toISOString();
      const future = new Date(Date.now() + 3_600_000).toISOString();
      processExecutor.addRunning(4243);
      for (const [pid, startedAt] of [
        [4242, fresh],
        [4243, future],
      ] as const) {
        filesystem.files.set(stateFilePath(config), JSON.stringify({ ...liveState(pid), startedAt }));
        const result = await startPreview(config, { ...deps, probeToken: async () => null });
        expect(result.action).toBe("started");
      }
    });

    it("reports already-running when the recorded port answers the state's token", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      processExecutor.addRunning(4242);
      filesystem.files.set(stateFilePath(config), JSON.stringify(liveState(4242)));
      const probed: number[] = [];

      const result = await startPreview(config, { ...deps, probeToken: async (port) => (probed.push(port), TOKEN) });

      expect(result).toEqual({ action: "already-running", pid: 4242, port: 3456, tenantId: "test-tenant" });
      expect(probed).toEqual([3456]);
      expect(processExecutor.calls.length).toBe(0);
    });
  });

  describe("stopPreview", () => {
    const runningState = (pid: number): PreviewState => ({
      pid,
      tenantId: "test-tenant",
      port: 3456,
      startedAt: "2026-01-01T00:00:00Z",
      token: TOKEN,
    });

    it.each([
      ["answers another token", async () => "someone-else"],
      ["answers nothing", async () => null],
    ])("never kills a live PID whose port %s, and removes the stale state", async (_name, probeToken) => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      processExecutor.addRunning(4242);
      filesystem.files.set(stateFilePath(config), JSON.stringify(runningState(4242)));
      let killed = 0;
      const kill = processExecutor.kill.bind(processExecutor);
      processExecutor.kill = (pid: number) => (killed++, kill(pid));

      const result = await stopPreview(config, { ...deps, probeToken });

      expect(result).toEqual({ action: "stale-removed", pid: 4242, tenantId: "test-tenant" });
      expect(killed).toBe(0);
      expect(processExecutor.isRunning(4242)).toBe(true);
      expect(filesystem.files.has(stateFilePath(config))).toBe(false);
    });

    it("probes the port recorded in the state and kills once the token matches", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      processExecutor.addRunning(4242);
      filesystem.files.set(stateFilePath(config), JSON.stringify(runningState(4242)));
      const probed: number[] = [];

      const result = await stopPreview(config, {
        ...deps,
        probeToken: async (port) => (probed.push(port), TOKEN),
      });

      expect(probed).toEqual([3456, 3456]);
      expect(result.action).toBe("stopped");
      expect(processExecutor.isRunning(4242)).toBe(false);
    });

    it("probes again right before signalling and kills nothing when the preview is gone by then", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      processExecutor.addRunning(4242);
      filesystem.files.set(stateFilePath(config), JSON.stringify(runningState(4242)));
      const answers: Array<string | null> = [TOKEN, null];
      let killed = 0;
      const kill = processExecutor.kill.bind(processExecutor);
      processExecutor.kill = (pid: number) => (killed++, kill(pid));

      const result = await stopPreview(config, { ...deps, probeToken: async () => answers.shift() ?? null });

      expect(result.action).toBe("stale-removed");
      expect(killed).toBe(0);
      expect(filesystem.files.has(stateFilePath(config))).toBe(false);
    });

    it("re-checks liveness after the last probe and signals nothing when the PID exited meanwhile", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      processExecutor.addRunning(4242);
      filesystem.files.set(stateFilePath(config), JSON.stringify(runningState(4242)));
      let probes = 0;
      let signals = 0;
      const isRunning = processExecutor.isRunning.bind(processExecutor);
      let exited = false;
      processExecutor.isRunning = (pid: number) => !exited && isRunning(pid);
      processExecutor.kill = () => (signals++, true);

      // The preview answers its token both times, then exits while the second answer is on its way back.
      const result = await stopPreview(config, {
        ...deps,
        probeToken: async () => {
          if (++probes === 2) exited = true;
          return TOKEN;
        },
      });

      expect(probes).toBe(2);
      expect(result.action).toBe("stale-removed");
      expect(signals).toBe(0);
      expect(filesystem.files.has(stateFilePath(config))).toBe(false);
    });

    it("treats a state file without a token as invalid and kills nothing", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();
      processExecutor.addRunning(4242);
      const { token: _token, ...legacy } = runningState(4242);
      filesystem.files.set(stateFilePath(config), JSON.stringify(legacy));

      const result = await stopPreview(config, deps);

      expect(result.action).toBe("not-running");
      expect(processExecutor.isRunning(4242)).toBe(true);
      expect(filesystem.files.has(stateFilePath(config))).toBe(false);
    });

    it("stops a running preview and removes state file", async () => {
      const { deps, processExecutor, filesystem } = createDeps();
      const config = createPreviewConfig();

      // Simulate running process
      const pid = 7777;
      processExecutor.addRunning(pid);
      const state: PreviewState = {
        pid,
        tenantId: "test-tenant",
        port: 3000,
        startedAt: "2026-01-01T00:00:00Z",
        token: TOKEN,
      };
      filesystem.files.set(stateFilePath(config), JSON.stringify(state));

      const result = await stopPreview(config, deps);

      expect(result.action).toBe("stopped");
      if (result.action === "stopped") {
        expect(result.pid).toBe(pid);
        expect(result.tenantId).toBe("test-tenant");
      }

      // State file should be removed
      expect(filesystem.files.has(stateFilePath(config))).toBe(false);
    });

    it("detects stale PID and removes state", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig();

      // Simulate dead process state (not in running set)
      const state: PreviewState = {
        pid: 8888,
        tenantId: "test-tenant",
        port: 3000,
        startedAt: "2026-01-01T00:00:00Z",
        token: TOKEN,
      };
      filesystem.files.set(stateFilePath(config), JSON.stringify(state));

      const result = await stopPreview(config, deps);

      expect(result.action).toBe("stale-removed");
      if (result.action === "stale-removed") {
        expect(result.pid).toBe(8888);
        expect(result.tenantId).toBe("test-tenant");
      }

      // State file should be removed
      expect(filesystem.files.has(stateFilePath(config))).toBe(false);
    });

    it("returns not-running when no state file exists", async () => {
      const { deps } = createDeps();
      const config = createPreviewConfig();

      const result = await stopPreview(config, deps);

      expect(result.action).toBe("not-running");
      if (result.action === "not-running") {
        expect(result.tenantId).toBe("test-tenant");
      }
    });

    it("returns not-running when state file is corrupted", async () => {
      const { deps, filesystem } = createDeps();
      const config = createPreviewConfig();

      filesystem.files.set(stateFilePath(config), "corrupted{data}");

      const result = await stopPreview(config, deps);

      expect(result.action).toBe("not-running");

      // Corrupted file should be cleaned up
      expect(filesystem.files.has(stateFilePath(config))).toBe(false);
    });

    it("reports the correct tenant in all result types", async () => {
      const { deps } = createDeps();
      const config = createPreviewConfig({ tenantId: "custom-tenant" });

      const result = await stopPreview(config, deps);

      expect(result.tenantId).toBe("custom-tenant");
    });

    it("rejects invalid tenantId with stop-failed", async () => {
      const { deps } = createDeps();
      const config = createPreviewConfig({ tenantId: "INVALID ID" });

      const result = await stopPreview(config, deps);

      expect(result.action).toBe("stop-failed");
      if (result.action === "stop-failed") {
        expect(result.message).toContain("Invalid tenantId");
      }
    });

    it("returns stop-failed when kill fails", async () => {
      const processExecutor = new StubProcessExecutor();
      const filesystem = new StubFilesystem();
      const config = createPreviewConfig();

      // Simulate running process that can't be killed
      const state: PreviewState = {
        pid: 9999,
        tenantId: "test-tenant",
        port: 3000,
        startedAt: "2026-01-01T00:00:00Z",
        token: TOKEN,
      };
      filesystem.files.set(stateFilePath(config), JSON.stringify(state));
      // Mark as running but don't add to runningPids (kill will return false)
      // Override isRunning to return true for this PID
      processExecutor.isRunning = (pid: number) => pid === 9999;

      const result = await stopPreview(config, { processExecutor, filesystem, probeToken: async () => TOKEN });

      expect(result.action).toBe("stop-failed");
      if (result.action === "stop-failed") {
        expect(result.message).toContain("Failed to kill");
      }
    });
  });

  describe("Never throws", () => {
    it("startPreview returns state-unreadable when filesystem.exists throws", async () => {
      const processExecutor = new StubProcessExecutor();
      const filesystem: FilesystemPort = {
        async exists() {
          throw new Error("Permission denied");
        },
        async copyFile() {},
        async ensureDir() {},
        async readFile() {
          throw new Error("Permission denied");
        },
        async writeFile() {},
        async deleteFile() {},
        async readDir() {
          return [];
        },
      };
      const config = createPreviewConfig();

      // Must resolve, not reject
      const result = await startPreview(config, { processExecutor, filesystem });
      expect(result.action).toBe("state-unreadable");
      if (result.action === "state-unreadable") {
        expect(result.message).toContain("Permission denied");
      }
    });

    it("startPreview returns start-failed and kills process when state write fails after spawn", async () => {
      const processExecutor = new StubProcessExecutor();
      const filesystem: FilesystemPort = {
        async exists() {
          return false;
        },
        async copyFile() {},
        async ensureDir() {
          throw new Error("Cannot create dir");
        },
        async readFile() {
          throw new Error("Not found");
        },
        async writeFile() {
          throw new Error("Disk full");
        },
        async deleteFile() {},
        async readDir() {
          return [];
        },
      };
      const config = createPreviewConfig();

      const result = await startPreview(config, { processExecutor, filesystem });
      // Process should be killed and start-failed returned
      expect(result.action).toBe("start-failed");
      if (result.action === "start-failed") {
        expect(result.message).toContain("state write failed");
      }
    });

    it("stopPreview returns stop-failed when filesystem.exists throws", async () => {
      const processExecutor = new StubProcessExecutor();
      const filesystem: FilesystemPort = {
        async exists() {
          throw new Error("Permission denied");
        },
        async copyFile() {},
        async ensureDir() {},
        async readFile() {
          throw new Error("Permission denied");
        },
        async writeFile() {},
        async deleteFile() {},
        async readDir() {
          return [];
        },
      };
      const config = createPreviewConfig();

      const result = await stopPreview(config, { processExecutor, filesystem });
      expect(result.action).toBe("stop-failed");
      if (result.action === "stop-failed") {
        expect(result.message).toContain("Permission denied");
      }
    });

    it("stopPreview returns stop-failed when filesystem.readFile throws", async () => {
      const processExecutor = new StubProcessExecutor();
      const files = new Map<string, string>();
      const filesystem: FilesystemPort = {
        async exists(path) {
          return files.has(path);
        },
        async copyFile() {},
        async ensureDir() {},
        async readFile() {
          throw new Error("IO error");
        },
        async writeFile(path, content) {
          files.set(path, content);
        },
        async deleteFile(path) {
          files.delete(path);
        },
        async readDir() {
          return [];
        },
      };
      // Simulate state file exists but can't be read
      files.set("/state/preview-test-tenant.json", "data");
      const config = createPreviewConfig();

      const result = await stopPreview(config, { processExecutor, filesystem });
      expect(result.action).toBe("stop-failed");
      if (result.action === "stop-failed") {
        expect(result.message).toContain("IO error");
      }
    });
  });

  describe("Determinism", () => {
    it("produces identical results for identical inputs (start)", async () => {
      const results = [];
      for (let i = 0; i < 3; i++) {
        const { deps } = createDeps();
        const config = createPreviewConfig();
        const result = await startPreview(config, deps);
        // Exclude pid and startedAt from comparison (varies per run)
        results.push(result.action);
      }
      expect(new Set(results).size).toBe(1);
    });

    it("produces identical results for identical inputs (stop/not-running)", async () => {
      const results = [];
      for (let i = 0; i < 3; i++) {
        const { deps } = createDeps();
        const config = createPreviewConfig();
        results.push(await stopPreview(config, deps));
      }
      for (let i = 1; i < results.length; i++) {
        expect(results[i]).toEqual(results[0]);
      }
    });
  });
});
