/**
 * The framework-neutral core: the packed tarball, installed in a temporary project with no react, react-dom or
 * react-markdown, imports the root entry, /contracts and /behaviors under plain Node and loads no framework module. Every
 * later adapter extends the subpath list with its own entry.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CORE_SUBPATHS = [
  "@botanarede/sdk",
  "@botanarede/sdk/contracts",
  "@botanarede/sdk/behaviors",
  "@botanarede/sdk/forms",
  "@botanarede/sdk/interactions",
  "@botanarede/sdk/motion",
] as const;

describe("core without a framework", () => {
  it("imports the root entry, /contracts and /behaviors with no framework installed", () => {
    const root = join(__dirname, "..", "..");
    const project = mkdtempSync(join(tmpdir(), "sdk-core-"));
    const tarball = execFileSync("npm", ["pack", "--silent", "--pack-destination", project], {
      cwd: root,
      encoding: "utf8",
    }).trim();
    writeFileSync(join(project, "package.json"), JSON.stringify({ name: "core-check", type: "module" }));
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", join(project, tarball)], {
      cwd: project,
      stdio: "pipe",
    });
    const probe = [
      ...CORE_SUBPATHS.map((subpath) => `await import(${JSON.stringify(subpath)});`),
      "const loaded = Object.keys(process.moduleLoadList ?? {});",
      "console.log(JSON.stringify(loaded));",
    ].join("\n");
    writeFileSync(join(project, "probe.mjs"), probe);
    const output = execFileSync("node", ["probe.mjs"], { cwd: project, encoding: "utf8" });
    expect(output).not.toMatch(/react|react-dom|react-markdown/);
  }, 120_000);
});
