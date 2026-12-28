/**
 * Every public entry of the packed tarball, installed in a temporary project with only the required peers
 * (`zod`, `react`, `react-dom`) and no `react-markdown`, imports under plain Node, except `/react`, which exports
 * `CmsMarkdown` and so needs the peer. `/react/render` loads it lazily: a page without a Markdown section renders, a page
 * with one fails with a message naming the peer, and with the peer installed the same page renders.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Entry and its expected result without `react-markdown`: `ok`, or the text the import must fail with. */
const ENTRIES: ReadonlyArray<readonly [string, string]> = [
  ["@botanarede/sdk", "ok"],
  ["@botanarede/sdk/contracts", "ok"],
  ["@botanarede/sdk/deploy", "ok"],
  ["@botanarede/sdk/design", "ok"],
  ["@botanarede/sdk/agent-tools", "ok"],
  ["@botanarede/sdk/text", "ok"],
  ["@botanarede/sdk/behaviors", "ok"],
  ["@botanarede/sdk/interactions", "ok"],
  ["@botanarede/sdk/motion", "ok"],
  ["@botanarede/sdk/forms", "ok"],
  ["@botanarede/sdk/theme", "ok"],
  ["@botanarede/sdk/react/components", "ok"],
  ["@botanarede/sdk/operations", "ok"],
  ["@botanarede/sdk/connectors", "ok"],
  ["@botanarede/sdk/connectors/testing", "ok"],
  ["@botanarede/sdk/dock", "ok"],
  ["@botanarede/sdk/attestation", "ok"],
  ["@botanarede/sdk/attestation/app-check", "ok"],
  ["@botanarede/sdk/react/dock", "ok"],
  ["@botanarede/sdk/render", "ok"],
  ["@botanarede/sdk/react/render", "ok"],
  ["@botanarede/sdk/react/render/engine", "ok"],
  ["@botanarede/sdk/react/render/engine-assets", "ok"],
  ["@botanarede/sdk/react", "Cannot find package 'react-markdown'"],
];

const root = join(__dirname, "..", "..");
const fixtures = join(root, "tests", "fixtures", "render");

function run(cwd: string, args: string[]): string {
  try {
    return execFileSync("node", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();
  } catch (error) {
    const failure = error as { stderr?: Buffer | string; message: string };
    return `FAILED ${String(failure.stderr ?? failure.message)}`;
  }
}

/** Renders the synthetic full-kind page (has a Markdown section) and logo-only page (has none) with `/react/render`. */
const RENDER_PROBE = `
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { renderRelease } from "@botanarede/sdk/react/render";
const input = (name, kind) => ({
  document: JSON.parse(readFileSync(name + ".json", "utf8")),
  identity: { tenantId: name, revision: 1, configRevision: "c".repeat(64), kind },
  builtAt: "2026-12-09T13:00:00.000Z",
  data: { dataRevision: 1, publicTables: [], bindings: {} },
  engine: { version: "0.0.0-test", files: [
    { path: "/_cms/static/runtime." + createHash("sha256").update("").digest("hex").slice(0, 16) + ".js", content: new Uint8Array(), type: "text/javascript; charset=utf-8" },
    { path: "/icon.svg", content: new Uint8Array(), type: "image/svg+xml" },
  ] },
});
const outcome = (name, kind) => {
  try { return renderRelease(input(name, kind)).ok ? "rendered" : "refused"; }
  catch (error) { return "threw: " + error.message; }
};
console.log(JSON.stringify({ withoutMarkdown: outcome("tenant-b", "logo-only"), withMarkdown: outcome("tenant-a", "full") }));
`;

describe("every entry with only the required peers", () => {
  it("imports each entry as expected and renders lazily without react-markdown", () => {
    const project = mkdtempSync(join(tmpdir(), "sdk-peers-"));
    const tarball = execFileSync("npm", ["pack", "--silent", "--pack-destination", project], {
      cwd: root,
      encoding: "utf8",
    }).trim();
    writeFileSync(join(project, "package.json"), JSON.stringify({ name: "peers-check", type: "module" }));
    const install = (...extra: string[]) =>
      execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", ...extra], {
        cwd: project,
        stdio: "pipe",
      });
    install(join(project, tarball), "react@19.2.7", "react-dom@19.2.7");
    for (const name of ["tenant-a", "tenant-b"])
      copyFileSync(join(fixtures, `${name}.json`), join(project, `${name}.json`));
    writeFileSync(join(project, "render.mjs"), RENDER_PROBE);

    const results = ENTRIES.map(([entry]) => [
      entry,
      run(project, ["--input-type=module", "-e", `await import(${JSON.stringify(entry)}); console.log("ok");`]),
    ]);
    for (const [index, [entry, expected]] of ENTRIES.entries()) {
      const actual = results[index]![1]!;
      if (expected === "ok") expect(actual, entry).toBe("ok");
      else expect(actual, entry).toContain(expected);
    }

    const rendered = JSON.parse(run(project, ["render.mjs"]).split("\n").pop()!);
    expect(rendered.withoutMarkdown).toBe("rendered");
    expect(rendered.withMarkdown).toMatch(/^threw: .*react-markdown/);

    // Positive control: with the peer installed the same page renders.
    install("react-markdown@10.1.0");
    const withPeer = JSON.parse(run(project, ["render.mjs"]).split("\n").pop()!);
    expect(withPeer).toEqual({ withoutMarkdown: "rendered", withMarkdown: "rendered" });
    expect(
      run(project, ["--input-type=module", "-e", 'await import("@botanarede/sdk/react"); console.log("ok");']),
    ).toBe("ok");
  }, 240_000);
});
