/**
 * Integration tests for Node.js production adapters.
 *
 * Architecture: verifies adapters implement port contracts correctly.
 * These tests use the real filesystem and child_process.
 */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeFilesystem } from "../../../src/operations/adapters/node-filesystem.js";
import { NodeProcessExecutor } from "../../../src/operations/adapters/node-process-executor.js";

describe("NodeFilesystem", () => {
  let tempDir: string;
  let fs: NodeFilesystem;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "node-fs-test-"));
    fs = new NodeFilesystem();
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("exists() returns true for existing file", async () => {
    const filePath = join(tempDir, "file.txt");
    await writeFile(filePath, "content");

    expect(await fs.exists(filePath)).toBe(true);
  });

  it("exists() returns false for non-existing file", async () => {
    const filePath = join(tempDir, "no-such-file.txt");

    expect(await fs.exists(filePath)).toBe(false);
  });

  it("ensureDir() creates nested directories", async () => {
    const nested = join(tempDir, "a", "b", "c");

    await fs.ensureDir(nested);

    expect(await fs.exists(nested)).toBe(true);
  });

  it("copyFile() copies file content", async () => {
    const src = join(tempDir, "source.txt");
    const dst = join(tempDir, "dest.txt");
    await writeFile(src, "hello world");

    await fs.copyFile(src, dst);

    const content = await readFile(dst, "utf-8");
    expect(content).toBe("hello world");
  });

  it("copyFile() throws for non-existing source", async () => {
    const src = join(tempDir, "no-exist.txt");
    const dst = join(tempDir, "dest.txt");

    await expect(fs.copyFile(src, dst)).rejects.toThrow();
  });
});

describe("NodeProcessExecutor", () => {
  let executor: NodeProcessExecutor;

  beforeEach(() => {
    executor = new NodeProcessExecutor();
  });

  it("exec() returns exit code 0 and stdout for successful command", async () => {
    const result = await executor.exec("echo hello", { cwd: tmpdir() });

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe("hello");
  });

  it("exec() returns non-zero exit code for failing command", async () => {
    const result = await executor.exec("exit 42", { cwd: tmpdir() });

    expect(result.exitCode).not.toBe(0);
  });

  it("exec() passes environment variables", async () => {
    const result = await executor.exec("echo $TEST_VAR", {
      cwd: tmpdir(),
      env: { TEST_VAR: "injected-value" },
    });

    expect(result.stdout.trim()).toBe("injected-value");
  });

  it("exec() never throws — returns result even for unknown commands", async () => {
    const result = await executor.exec("nonexistent-command-xyz-12345", {
      cwd: tmpdir(),
    });

    // Should not throw; returns a non-zero exit or captured error
    expect(result.exitCode).not.toBe(0);
  });
});
