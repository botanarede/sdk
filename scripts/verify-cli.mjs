/**
 * verify-cli.mjs — end-to-end check of the built CLI.
 *
 * In a temp folder: `botanarede init` (only site.json, package.json, .gitignore), `botanarede build` (the release
 * files, each matching its manifest hash, no proxy), `botanarede dev` on a free loopback port (GET / is 200 with the
 * logo page, /missing is 404), then `botanarede stop`. Runs against dist/ after `pnpm build`; no network beyond
 * 127.0.0.1.
 */
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bin = join(root, "dist", "cli", "bin", "botanarede.mjs");
const work = mkdtempSync(join(tmpdir(), "botanarede-cli-e2e-"));
const project = join(work, "site");
const cli = (args, cwd = project) =>
  execFileSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const fail = (message) => {
  throw new Error(`verify-cli: ${message}`);
};

async function freePort() {
  return new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function fetchRetry(url) {
  for (let i = 0; i < 50; i++) {
    try {
      return await fetch(url, { redirect: "manual" });
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  fail(`no answer from ${url}`);
}

let started = false;
try {
  cli(["init", project], work);
  const created = readdirSync(project).sort();
  if (created.join(",") !== ".gitignore,package.json,site.json") fail(`init wrote ${created.join(", ")}`);

  cli(["build"]);
  const manifest = JSON.parse(readFileSync(join(project, "out", "cms-release.json"), "utf8"));
  for (const [path, entry] of Object.entries(manifest.files)) {
    const hash = createHash("sha256")
      .update(readFileSync(join(project, "out", `.${path}`)))
      .digest("hex");
    if (hash !== entry.sha256) fail(`${path} does not match its manifest hash`);
  }
  if (manifest.proxies.length !== 0 || manifest.requires.includes("proxy")) fail("the manifest has a proxy");
  if (manifest.release.kind !== "logo-only") fail(`release kind is ${manifest.release.kind}`);

  // `stop` never kills a live PID that is not the preview: the state file below names an unrelated process.
  const unrelated = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  try {
    mkdirSync(join(project, ".cms"), { recursive: true });
    const stateFile = join(project, ".cms", "preview-hello-world.json");
    const state = { pid: unrelated.pid, tenantId: "hello-world", port: await freePort(), startedAt: "x", token: "t" };
    writeFileSync(stateFile, JSON.stringify(state));
    cli(["stop"]);
    if (existsSync(stateFile)) fail("stop left the stale state file");
    process.kill(unrelated.pid, 0); // throws when stop killed the unrelated process
  } finally {
    unrelated.kill();
  }

  const port = await freePort();
  cli(["dev", "--port", String(port)]);
  started = true;
  const home = await fetchRetry(`http://127.0.0.1:${port}/`);
  const html = await home.text();
  if (home.status !== 200 || !html.includes('alt="Bota na Rede"')) fail(`GET / answered ${home.status}`);
  if (!home.headers.get("content-security-policy")) fail("GET / has no Content-Security-Policy");
  const missing = await fetchRetry(`http://127.0.0.1:${port}/missing`);
  if (missing.status !== 404) fail(`GET /missing answered ${missing.status}`);
  console.log(
    `CLI end-to-end: init, build (${Object.keys(manifest.files).length} files), dev on 127.0.0.1:${port}, stop — OK`,
  );
} finally {
  if (started) cli(["stop"]);
  rmSync(work, { recursive: true, force: true });
}
