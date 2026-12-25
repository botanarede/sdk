/**
 * The local dev server: loopback only, answers from the release manifest (clean URLs, 404,
 * security headers, 301 redirects), rebuilds when the site document changes and keeps the last good build when a
 * rebuild fails. Real engine with synthetic engine assets; no network beyond 127.0.0.1.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildSite } from "../../src/operations/build-site.js";
import type { SiteEngine } from "../../src/operations/build-types.js";
import { NodeFilesystem } from "../../src/operations/adapters/node-filesystem.js";
import { NodeReleaseOutput } from "../../src/operations/adapters/node-release-output.js";
import {
  DEV_HOST,
  runDevServer,
  startStaticServer,
  type StaticServer,
} from "../../src/operations/adapters/node-static-server.js";
import { PREVIEW_PROBE_PATH } from "../../src/operations/preview-types.js";
import { routeRequest } from "../../src/operations/static-routing.js";
import { canonicalJson, logoOnlyProblems, renderRelease, sha256Hex } from "../../src/react/render/index.js";
import { ENGINE } from "../render/render-helpers.js";

const HELLO_WORLD = JSON.parse(readFileSync(join(__dirname, "../../src/templates/hello-world.json"), "utf8"));
const engine: SiteEngine = {
  render: renderRelease as SiteEngine["render"],
  assets: ENGINE,
  canonicalJson,
  sha256Hex,
  logoOnlyProblems,
};

function withRedirect(document: Record<string, any>) {
  return { ...document, site: { ...document.site, redirects: [{ from: "/old-home", to: "/" }] } };
}

describe("routeRequest", () => {
  const result = renderRelease({
    document: withRedirect(HELLO_WORLD),
    identity: { tenantId: "hello-world", revision: 1, configRevision: "a".repeat(64), kind: "full" },
    builtAt: "2026-12-09T12:00:00.000Z",
    data: { dataRevision: 0, publicTables: [], bindings: {} },
    engine: ENGINE,
    standalone: true,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  const { manifest } = result;

  it("serves routes by clean URL and files by path, with the security headers", () => {
    const root = routeRequest(manifest, "/");
    expect(root).toMatchObject({ status: 200, file: "/index.html" });
    expect(root.headers["Content-Security-Policy"]).toContain("default-src 'self'");
    expect(root.headers["Content-Type"]).toBe("text/html; charset=utf-8");
    expect(routeRequest(manifest, "/robots.txt")).toMatchObject({ status: 200, file: "/robots.txt" });
    expect(routeRequest(manifest, ENGINE.files[0]!.path).headers["Cache-Control"]).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(routeRequest(manifest, "/cms-release.json").headers).toMatchObject({
      "Cache-Control": "no-cache",
      "X-Robots-Tag": "noindex",
    });
  });

  it("answers unknown paths and route files with 404.html, redirects with 301", () => {
    expect(routeRequest(manifest, "/missing")).toMatchObject({ status: 404, file: "/404.html" });
    expect(routeRequest(manifest, "/index.html")).toMatchObject({ status: 404, file: "/404.html" });
    expect(routeRequest(manifest, "/old-home")).toMatchObject({ status: 301, location: "/" });
    expect(routeRequest(manifest, "/missing/")).toMatchObject({ status: 301, location: "/missing" });
  });
});

describe("dev server", () => {
  let project: string;
  let server: StaticServer | undefined;
  const sitePath = () => join(project, "site.json");
  const out = () => join(project, "out");
  const build = () =>
    buildSite(
      { projectPath: project, outputPath: out(), builtAt: "2026-12-09T12:00:00.000Z" },
      { filesystem: new NodeFilesystem(), output: new NodeReleaseOutput(), engine },
    );

  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), "cms-dev-"));
    writeFileSync(sitePath(), JSON.stringify(withRedirect(HELLO_WORLD)));
  });
  afterEach(async () => {
    await server?.close();
    server = undefined;
    rmSync(project, { recursive: true, force: true });
  });

  it("listens on 127.0.0.1 only and serves the release with its status codes and headers", async () => {
    await build();
    server = await startStaticServer(out(), 0);
    const base = `http://${DEV_HOST}:${server.port}`;

    const root = await fetch(`${base}/`);
    expect(root.status).toBe(200);
    const html = await root.text();
    expect(html).toContain('alt="Bota na Rede"');
    expect(html).toMatch(/<script type="module" src="\/_cms\/static\/runtime\.[a-f0-9]{16}\.js"><\/script>/);
    expect(root.headers.get("content-security-policy")).toContain("script-src 'self'");
    expect(root.headers.get("x-frame-options")).toBe("DENY");

    const missing = await fetch(`${base}/missing`);
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe(readFileSync(join(out(), "404.html"), "utf8"));

    const moved = await fetch(`${base}/old-home`, { redirect: "manual" });
    expect(moved.status).toBe(301);
    expect(moved.headers.get("location")).toBe("/");
  });

  it("answers its preview token on the probe path only when it has one", async () => {
    await build();
    server = await startStaticServer(out(), 0, "tok-123");
    const answered = await fetch(`http://${DEV_HOST}:${server.port}${PREVIEW_PROBE_PATH}`);
    expect(answered.status).toBe(200);
    expect(await answered.json()).toEqual({ token: "tok-123" });
    expect(answered.headers.get("access-control-allow-origin")).toBeNull();
    await server.close();

    server = await startStaticServer(out(), 0);
    expect((await fetch(`http://${DEV_HOST}:${server.port}${PREVIEW_PROBE_PATH}`)).status).toBe(404);
  });

  it("rebuilds after site.json changes and keeps the last good build when a rebuild fails", async () => {
    const lines: string[] = [];
    server = await runDevServer({
      outputPath: out(),
      documentPath: sitePath(),
      port: 0,
      build,
      log: (m) => lines.push(m),
      interval: 50,
    });
    const base = `http://${DEV_HOST}:${server.port}`;
    expect(await (await fetch(`${base}/`)).text()).toContain("<title>Hello, world");

    const until = async (check: () => Promise<boolean>) => {
      for (let i = 0; i < 100; i++) {
        if (await check()) return;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error(`timed out; log: ${lines.join(" | ")}`);
    };

    writeFileSync(
      sitePath(),
      JSON.stringify({
        ...HELLO_WORLD,
        site: { ...HELLO_WORLD.site, title: "Changed title" },
        tenant: { ...HELLO_WORLD.tenant, pages: [{ ...HELLO_WORLD.tenant.pages[0], title: "Changed title" }] },
      }),
    );
    await until(async () => (await (await fetch(`${base}/`)).text()).includes("Changed title"));

    writeFileSync(sitePath(), JSON.stringify({ ...HELLO_WORLD, site: { ...HELLO_WORLD.site, baseUrl: undefined } }));
    await until(async () => lines.some((l) => l.startsWith("Rebuild failed")));
    const after = await fetch(`${base}/`);
    expect(after.status).toBe(200);
    expect(await after.text()).toContain("Changed title");
  });
});
