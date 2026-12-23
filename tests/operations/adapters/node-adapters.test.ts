/**
 * Integration tests for Node.js production adapters.
 *
 * Architecture: verifies adapters implement port contracts correctly.
 * These tests use the real filesystem and child_process.
 */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile, readFile, stat } from "node:fs/promises";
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

  it.skipIf(process.platform === "win32")(
    "writeFile() with a mode sets it, also on a file that already exists",
    async () => {
      const file = join(tempDir, "state.json");
      await writeFile(file, "old", { mode: 0o644 });

      await fs.writeFile(file, "new", { mode: 0o600 });

      expect(await readFile(file, "utf-8")).toBe("new");
      expect((await stat(file)).mode & 0o777).toBe(0o600);
    },
  );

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

  it("exec() returns the exit code of a failing command", async () => {
    const result = await executor.exec([process.execPath, "-e", "process.exit(42)"], { cwd: tmpdir() });

    expect(result.exitCode).toBe(42);
  });

  it("exec() passes environment variables", async () => {
    const result = await executor.exec([process.execPath, "-e", "console.log(process.env.TEST_VAR)"], {
      cwd: tmpdir(),
      env: { TEST_VAR: "injected-value" },
    });

    expect(result.stdout.trim()).toBe("injected-value");
  });

  it("exec() passes an argv element with $(...), ; and spaces as one literal argument, without a shell", async () => {
    const dir = await mkdtemp(join(tmpdir(), "node-exec-argv-"));
    try {
      const marker = join(dir, "pwned");
      const literal = `a b $(touch "${marker}"); touch "${marker}" \`touch "${marker}"\``;
      const result = await executor.exec([process.execPath, "-e", "console.log(process.argv[1])", literal], {
        cwd: dir,
      });

      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBe(literal);
      await expect(readFile(marker)).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("exec() does not interpret a command-line string with a shell", async () => {
    const result = await executor.exec("echo $(id);x", { cwd: tmpdir() });

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe("$(id);x");
  });

  it("exec() reports an empty command without throwing", async () => {
    const result = await executor.exec([], { cwd: tmpdir() });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("Empty command");
  });

  it("spawn() passes an argv element with $(...) and ; literally, and kill() ends the process group", async () => {
    const dir = await mkdtemp(join(tmpdir(), "node-spawn-argv-"));
    try {
      const out = join(dir, "argv.json");
      const marker = join(dir, "pwned");
      const literal = `x; touch "${marker}" $(touch "${marker}")`;
      const script = `require("node:fs").writeFileSync(${JSON.stringify(out)}, JSON.stringify(process.argv.slice(1))); setInterval(() => {}, 1000);`;
      const { pid } = await executor.spawn([process.execPath, "-e", script, literal], { cwd: dir });
      try {
        for (let i = 0; i < 50; i++) {
          if (
            await readFile(out).then(
              () => true,
              () => false,
            )
          )
            break;
          await new Promise((r) => setTimeout(r, 100));
        }
        expect(JSON.parse(await readFile(out, "utf8"))).toEqual([literal]);
        await expect(readFile(marker)).rejects.toThrow();
        expect(executor.isRunning(pid)).toBe(true);
      } finally {
        expect(executor.kill(pid)).toBe(true);
      }
      for (let i = 0; i < 50 && executor.isRunning(pid); i++) await new Promise((r) => setTimeout(r, 100));
      expect(executor.isRunning(pid)).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("exec() never throws — returns result even for unknown commands", async () => {
    const result = await executor.exec("nonexistent-command-xyz-12345", {
      cwd: tmpdir(),
    });

    // Should not throw; returns a non-zero exit or captured error
    expect(result.exitCode).not.toBe(0);
  });
});
