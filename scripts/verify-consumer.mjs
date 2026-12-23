/**
 * verify-consumer.mjs — a new project built from the packed tarball, the way a consumer gets it.
 *
 * Packs the package (`npm pack`), runs `botanarede init` from the built dist, checks the generated SDK dependency is
 * exactly this package's version, installs the local tarball into the new project with npm, then runs the installed
 * `botanarede` bin: `build`, `dev` (GET / answers 200 on 127.0.0.1) and `stop`. Needs `pnpm build` first and network
 * access to the npm registry for the peer dependencies. Run it with `pnpm verify:consumer`.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const distBin = join(root, "dist", "cli", "bin", "botanarede.mjs");
const work = mkdtempSync(join(tmpdir(), "botanarede-consumer-"));
const project = join(work, "site");
const run = (file, args, cwd) => execFileSync(file, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const fail = (message) => {
  throw new Error(`verify-consumer: ${message}`);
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
let installedBin;
try {
  const packed = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", work], root));
  const tarball = join(work, packed[0].filename);

  run(process.execPath, [distBin, "init", project], work);
  const created = readdirSync(project).sort();
  if (created.join(",") !== ".gitignore,package.json,site.json") fail(`init wrote ${created.join(", ")}`);
  const range = JSON.parse(readFileSync(join(project, "package.json"), "utf8")).dependencies?.[pkg.name];
  if (range !== pkg.version) fail(`init wrote ${pkg.name}@${range}, expected the exact ${pkg.version}`);

  run("npm", ["install", "--no-audit", "--no-fund", tarball], project);
  installedBin = join(project, "node_modules", ".bin", "botanarede");
  run(installedBin, ["build"], project);

  const port = await freePort();
  run(installedBin, ["dev", "--port", String(port)], project);
  started = true;
  const home = await fetchRetry(`http://127.0.0.1:${port}/`);
  if (home.status !== 200) fail(`GET / answered ${home.status}`);
  console.log(
    `Consumer check: ${pkg.name}@${pkg.version} init (exact ${pkg.version}), install from tarball, build, dev 200, stop — OK`,
  );
} finally {
  if (started) run(installedBin, ["stop"], project);
  rmSync(work, { recursive: true, force: true });
}
