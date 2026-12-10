/**
 * Process-stub tests demonstrating spawned child process verification.
 *
 * These tests establish the pattern for later operational workflow tests
 * by spawning child processes and verifying their exit codes, stdout, and stderr.
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("process-stub infrastructure", () => {
  it("spawns a child process and captures exit code 0", () => {
    const result = spawnSync(process.execPath, ["-e", "process.exit(0)"], {
      encoding: "utf8",
      timeout: 5000,
    });

    expect(result.status).toBe(0);
    expect(result.error).toBeUndefined();
  });

  it("spawns a child process and captures non-zero exit code", () => {
    const result = spawnSync(process.execPath, ["-e", "process.exit(1)"], {
      encoding: "utf8",
      timeout: 5000,
    });

    expect(result.status).toBe(1);
    expect(result.error).toBeUndefined();
  });

  it("captures stdout from a spawned process", () => {
    const result = spawnSync(
      process.execPath,
      ["-e", 'process.stdout.write("hello stdout")'],
      { encoding: "utf8", timeout: 5000 },
    );

    expect(result.status).toBe(0);
    expect(result.stdout).toBe("hello stdout");
  });

  it("captures stderr from a spawned process", () => {
    const result = spawnSync(
      process.execPath,
      ["-e", 'process.stderr.write("hello stderr")'],
      { encoding: "utf8", timeout: 5000 },
    );

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("hello stderr");
  });

  it("runs verify-boundaries.mjs as a process stub pattern", () => {
    const script = resolve("scripts/verify-boundaries.mjs");
    const result = spawnSync(process.execPath, [script], {
      cwd: resolve("."),
      encoding: "utf8",
      timeout: 25000,
    });

    // The boundary script should pass on a valid project
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Boundary verification passed");
  }, 30_000);

  it("detects process timeout via error property", () => {
    const result = spawnSync(
      process.execPath,
      ["-e", "setTimeout(() => {}, 60000)"],
      { encoding: "utf8", timeout: 100 },
    );

    // Timed-out processes have result.error set
    expect(result.error).toBeDefined();
    expect(result.error!.message).toContain("ETIMEDOUT");
  });

  it("produces deterministic output for identical inputs", () => {
    const script = resolve("scripts/verify-boundaries.mjs");
    const runs = Array.from({ length: 3 }, () =>
      spawnSync(process.execPath, [script], {
        cwd: resolve("."),
        encoding: "utf8",
        timeout: 10000,
      }),
    );

    // All runs produce identical stdout
    for (let i = 1; i < runs.length; i++) {
      expect(runs[i].stdout).toBe(runs[0].stdout);
      expect(runs[i].status).toBe(runs[0].status);
    }
  }, 30000);
});
