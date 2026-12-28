/**
 * The framework-neutral core: the packed tarball, installed in a temporary project with no react, react-dom or
 * react-markdown, imports every framework-free public entry under plain Node and loads no framework module. Every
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
  "@botanarede/sdk/connectors",
  "@botanarede/sdk/connectors/testing",
  "@botanarede/sdk/forms",
  "@botanarede/sdk/interactions",
  "@botanarede/sdk/motion",
  "@botanarede/sdk/deploy",
  "@botanarede/sdk/design",
  "@botanarede/sdk/agent-tools",
  "@botanarede/sdk/text",
  "@botanarede/sdk/dock",
  "@botanarede/sdk/operations",
  "@botanarede/sdk/render",
  "@botanarede/sdk/theme",
  "@botanarede/sdk/attestation",
  // `firebase` is an optional peer that is not installed here: the adapter only imports it on the first token.
  "@botanarede/sdk/attestation/app-check",
] as const;

describe("core without a framework", () => {
  it("imports every framework-free public entry with no framework installed", () => {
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
    // The autoplay controller runs under plain Node with fake ports: it ticks once, then a pause stops it.
    const autoplay = [
      'const { createAutoplayController } = await import("@botanarede/sdk/interactions");',
      "const timers = new Set();",
      "let ticks = 0;",
      "const controller = createAutoplayController({",
      "  interval: 10,",
      "  onAdvance: () => { ticks += 1; },",
      "  scheduler: { setInterval: (callback) => { const timer = { callback }; timers.add(timer); return timer; }, clearInterval: (timer) => { timers.delete(timer); } },",
      "  reducedMotion: { matches: () => false, subscribe: () => () => {} },",
      "});",
      "controller.start();",
      "for (const timer of timers) timer.callback();",
      "controller.pause();",
      'if (ticks !== 1 || timers.size !== 0) throw new Error("autoplay controller misbehaved");',
    ];
    // The reveal and page-transition CSS come from /motion under plain Node, with no framework installed.
    const reveal = [
      'const { revealCss, pageTransitionCss } = await import("@botanarede/sdk/motion");',
      'if (!revealCss(["fade", "rise"]).includes(\'[data-cms-reveal="rise"]\') || !pageTransitionCss().includes("@view-transition"))',
      '  throw new Error("reveal css misbehaved");',
    ];
    const probe = [
      ...CORE_SUBPATHS.map((subpath) => `await import(${JSON.stringify(subpath)});`),
      ...autoplay,
      ...reveal,
      'try { import.meta.resolve("react"); throw new Error("react resolved without a framework installed"); } catch (error) { if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error; }',
      "const loaded = Object.keys(process.moduleLoadList ?? {});",
      "console.log(JSON.stringify(loaded));",
    ].join("\n");
    writeFileSync(join(project, "probe.mjs"), probe);
    const output = execFileSync("node", ["probe.mjs"], { cwd: project, encoding: "utf8" });
    expect(output).not.toMatch(/react|react-dom|react-markdown/);
  }, 120_000);
});
