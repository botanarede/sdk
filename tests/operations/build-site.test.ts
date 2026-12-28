/**
 * The local static build: a site document becomes the engine's standalone release in `out/`,
 * replaced as a whole; an invalid document reports the engine's problems and leaves `out/` unchanged; a fixed build
 * time gives byte-identical output. Runs the real engine with synthetic engine assets (no network, no credential).
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildSite, localRenderInput, siteProblems } from "../../src/operations/build-site.js";
import type { SiteEngine } from "../../src/operations/build-types.js";
import { NodeFilesystem } from "../../src/operations/adapters/node-filesystem.js";
import { NodeReleaseOutput } from "../../src/operations/adapters/node-release-output.js";
import { canonicalJson, logoOnlyProblems, renderRelease, sha256Hex } from "../../src/react/render/index.js";
import { ENGINE } from "../render/render-helpers.js";

const HELLO_WORLD = readFileSync(join(__dirname, "../../src/templates/hello-world.json"), "utf8");
const BUILT_AT = "2026-12-09T12:00:00.000Z";

const engine: SiteEngine = {
  render: renderRelease as SiteEngine["render"],
  assets: ENGINE,
  canonicalJson,
  sha256Hex,
  logoOnlyProblems,
};

function listFiles(root: string, dir = root): string[] {
  return readdirSync(dir)
    .flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? listFiles(root, path) : [`/${relative(root, path)}`];
    })
    .sort();
}

describe("localRenderInput / siteProblems", () => {
  const document = JSON.parse(HELLO_WORLD);

  it("derives the local identity from the document", () => {
    const input = localRenderInput(document, BUILT_AT, engine);
    expect(input.identity).toEqual({
      tenantId: "hello-world",
      revision: 1,
      configRevision: sha256Hex(canonicalJson(document)),
      kind: "full",
    });
    expect(input.standalone).toBe(true);
    expect(input.data).toEqual({ dataRevision: 0, publicTables: [], bindings: {} });
  });

  it("keeps the full kind when the document has no logo", () => {
    const withoutLogo = { ...document, site: { ...document.site, logo: undefined } };
    expect(localRenderInput(withoutLogo, BUILT_AT, engine).identity.kind).toBe("full");
  });

  it("reports no problem for the template and the engine's problems otherwise", () => {
    expect(siteProblems(document, engine)).toEqual([]);
    const noBaseUrl = { ...document, site: { ...document.site, baseUrl: undefined } };
    expect(siteProblems(noBaseUrl, engine)).toContain(
      "missing_base_url: site.baseUrl is required for a static release",
    );
  });
});

describe("buildSite", () => {
  let project: string;
  let out: string;
  const deps = () => ({ filesystem: new NodeFilesystem(), output: new NodeReleaseOutput(), engine });

  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), "cms-build-"));
    out = join(project, "out");
    writeFileSync(join(project, "site.json"), HELLO_WORLD);
  });
  afterEach(() => rmSync(project, { recursive: true, force: true }));

  it("writes exactly the engine's release files, each matching its manifest hash, with no proxy", async () => {
    const result = await buildSite({ projectPath: project, outputPath: out, builtAt: BUILT_AT }, deps());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.tenantId).toBe("hello-world");

    const expected = renderRelease(localRenderInput(JSON.parse(HELLO_WORLD), BUILT_AT, engine) as never);
    if (!expected.ok) throw new Error("render failed");
    expect(listFiles(out)).toEqual(expected.files.map((f) => f.path).sort());
    expect(listFiles(out)).toEqual(
      [
        "/404.html",
        ENGINE.files[0]!.path,
        "/_cms/text/en-US.json",
        "/_cms/theme.css",
        "/cms-release.json",
        "/faq.html",
        "/icon.svg",
        "/index.html",
        "/robots.txt",
        "/sitemap.xml",
      ].sort(),
    );
    const manifest = JSON.parse(readFileSync(join(out, "cms-release.json"), "utf8"));
    for (const [path, entry] of Object.entries(manifest.files as Record<string, { sha256: string }>)) {
      expect(sha256Hex(new Uint8Array(readFileSync(join(out, path))))).toBe(entry.sha256);
    }
    expect(manifest.proxies).toEqual([]);
    expect(manifest.requires).not.toContain("proxy");
    expect(manifest.release.kind).toBe("full");
    expect(readFileSync(join(out, "index.html"), "utf8")).toContain('alt="Hello, world"');
  });

  it("is byte-identical across two builds with the same build time", async () => {
    await buildSite({ projectPath: project, outputPath: out, builtAt: BUILT_AT }, deps());
    const first = new Map(listFiles(out).map((p) => [p, readFileSync(join(out, p)).toString("base64")]));
    await buildSite({ projectPath: project, outputPath: out, builtAt: BUILT_AT }, deps());
    const second = new Map(listFiles(out).map((p) => [p, readFileSync(join(out, p)).toString("base64")]));
    expect(second).toEqual(first);
  });

  it("an invalid document prints the engine's problems and leaves out/ unchanged", async () => {
    mkdirSync(out);
    writeFileSync(join(out, "keep.txt"), "previous");
    const document = JSON.parse(HELLO_WORLD);
    delete document.site.baseUrl;
    writeFileSync(join(project, "site.json"), JSON.stringify(document));

    const result = await buildSite({ projectPath: project, outputPath: out, builtAt: BUILT_AT }, deps());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure).toMatchObject({ stage: "render", code: "RENDER_FAILED" });
    expect(result.failure.problems).toContain("missing_base_url: site.baseUrl is required for a static release");
    expect(listFiles(out)).toEqual(["/keep.txt"]);
  });

  it("reports a missing or malformed site document", async () => {
    rmSync(join(project, "site.json"));
    const missing = await buildSite({ projectPath: project, outputPath: out }, deps());
    expect(missing.ok || missing.failure.code).toBe("DOCUMENT_NOT_FOUND");
    writeFileSync(join(project, "site.json"), "{ nope");
    const malformed = await buildSite({ projectPath: project, outputPath: out }, deps());
    expect(malformed.ok || malformed.failure.code).toBe("INVALID_DOCUMENT");
  });

  it("refuses relative paths and reports a write failure without touching out/", async () => {
    const relativePaths = await buildSite({ projectPath: "site", outputPath: "out" }, deps());
    expect(relativePaths.ok || relativePaths.failure.code).toBe("INVALID_BUILD_CONFIGURATION");
    const failing = await buildSite(
      { projectPath: project, outputPath: out, builtAt: BUILT_AT },
      { ...deps(), output: { replace: () => Promise.reject(new Error("disk full")) } },
    );
    expect(failing.ok || failing.failure).toMatchObject({ stage: "write", code: "WRITE_FAILED" });
  });
});

describe("NodeReleaseOutput", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "cms-out-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("replaces the whole folder and leaves no temp folder", async () => {
    const out = join(root, "out");
    mkdirSync(out);
    writeFileSync(join(out, "stale.html"), "old");
    await new NodeReleaseOutput().replace(out, [{ path: "/a/b.html", content: new TextEncoder().encode("new") }]);
    expect(listFiles(out)).toEqual(["/a/b.html"]);
    expect(readdirSync(root)).toEqual(["out"]);
  });

  it("refuses a path outside the folder and keeps the previous folder", async () => {
    const out = join(root, "out");
    mkdirSync(out);
    writeFileSync(join(out, "keep.html"), "old");
    await expect(
      new NodeReleaseOutput().replace(out, [{ path: "/../escape.html", content: new Uint8Array() }]),
    ).rejects.toThrow("not allowed");
    expect(listFiles(out)).toEqual(["/keep.html"]);
    expect(readdirSync(root)).toEqual(["out"]);
  });
});
