#!/usr/bin/env node
/**
 * Byte-identity check: renders the synthetic fixtures and the hello-world template with the built engine at HEAD
 * and at a base ref, and lists the release files that differ. Usage: `pnpm build && node scripts/render-diff.mjs
 * <base-ref>`. The base ref is rendered from a temporary git worktree built the same way; prints `0 files differ`
 * when the bytes agree.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const baseRef = process.argv[2];
if (!baseRef) {
  console.error("usage: node scripts/render-diff.mjs <base-ref>");
  process.exit(2);
}
const root = process.cwd();

async function renderFixtures(dir) {
  // A base ref from before the engine moved under /react/render still builds it at the earlier directory.
  const engineDir = ["dist/react/render/engine", "dist/render/engine"].find((path) => existsSync(join(dir, path)));
  const engine = await import(join(dir, engineDir, "index.mjs"));
  const { ENGINE_ASSETS } = await import(join(dir, engineDir, "assets.mjs"));
  const out = new Map();
  const subjects = [
    { name: "tenant-a", file: "tests/fixtures/render/tenant-a.json" },
    { name: "tenant-b", file: "tests/fixtures/render/tenant-b.json" },
    { name: "hello-world", file: "src/templates/hello-world.json" },
  ];
  for (const { name, file: source } of subjects) {
    const document = JSON.parse(readFileSync(join(dir, source), "utf8"));
    const result = engine.renderRelease({
      document,
      identity: {
        tenantId: name,
        revision: 7,
        configRevision: "c".repeat(64),
        kind: name === "tenant-b" ? "logo-only" : "full",
      },
      builtAt: "2026-12-09T13:00:00.000Z",
      data: { dataRevision: 3, publicTables: [], bindings: {} },
      engine: ENGINE_ASSETS,
    });
    if (!result.ok) throw new Error(`${name}: ${JSON.stringify(result.problems)}`);
    for (const file of result.files) out.set(`${name}${file.path}`, file.sha256);
  }
  return out;
}

const head = await renderFixtures(root);
const worktree = mkdtempSync(join(tmpdir(), "render-diff-"));
try {
  execFileSync("git", ["worktree", "add", "--detach", worktree, baseRef], { cwd: root, stdio: "pipe" });
  execFileSync("pnpm", ["install", "--frozen-lockfile"], { cwd: worktree, stdio: "pipe" });
  execFileSync("pnpm", ["build"], { cwd: worktree, stdio: "pipe" });
  const base = await renderFixtures(worktree);
  const differing = [...new Set([...head.keys(), ...base.keys()])]
    .filter((key) => head.get(key) !== base.get(key))
    .sort();
  for (const key of differing) console.log(key);
  console.log(`${differing.length} files differ`);
  process.exitCode = differing.length === 0 ? 0 : 1;
} finally {
  try {
    execFileSync("git", ["worktree", "remove", "--force", worktree], { cwd: root, stdio: "pipe" });
  } catch {
    rmSync(worktree, { recursive: true, force: true });
  }
}
