/**
 * Menu-sheet browser test: the built release, served on 127.0.0.1 and driven in headless Chrome at 390x844,
 * opens and closes its menu sheet at `/` and under a base path, with no 404 and no page error. This is the proof
 * a project site under a path prefix hydrates. Runs in the CI `browser` job with the preinstalled Chrome;
 * locally it needs `pnpm build` first and a Chrome binary (`CHROME_PATH` or a standard location).
 */
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import puppeteer, { type Browser } from "puppeteer-core";

const ROOT = join(__dirname, "..", "..");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((path): path is string => Boolean(path));

interface ReleaseFile {
  readonly path: string;
  readonly content: Uint8Array;
  readonly type: string;
}

async function render(basePath?: string): Promise<readonly ReleaseFile[]> {
  const engine = (await import(join(ROOT, "dist/react/render/engine/index.mjs"))) as {
    renderRelease: (input: unknown) => { ok: boolean; files?: readonly ReleaseFile[]; problems?: unknown };
    canonicalJson: (value: unknown) => string;
    sha256Hex: (text: string) => string;
  };
  const assets = (await import(join(ROOT, "dist/react/render/engine/assets.mjs"))) as { ENGINE_ASSETS: unknown };
  const document = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/render/tenant-a.json"), "utf8")) as {
    tenant: { tenantId: string; pages: { sections: unknown[] }[] };
  };
  // The fixture's home media point at files the release does not ship; the test serves the chrome only.
  for (const page of document.tenant.pages) page.sections = [];
  const result = engine.renderRelease({
    document,
    identity: {
      tenantId: document.tenant.tenantId,
      revision: 1,
      configRevision: engine.sha256Hex(engine.canonicalJson(document)),
      kind: "full",
    },
    builtAt: "2026-12-09T13:00:00.000Z",
    data: { dataRevision: 0, publicTables: [], bindings: {} },
    engine: assets.ENGINE_ASSETS,
    standalone: true,
    ...(basePath !== undefined ? { basePath } : {}),
  });
  if (!result.ok || !result.files) throw new Error(JSON.stringify(result.problems));
  return result.files;
}

function serve(files: readonly ReleaseFile[], prefix: string): Promise<{ server: Server; origin: string }> {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    let path = url.pathname;
    if (prefix !== "/" && path.startsWith(prefix)) path = `/${path.slice(prefix.length)}`;
    if (path === "/") path = "/index.html";
    if (!path.includes(".") && byPath.has(`${path}.html`)) path = `${path}.html`;
    const file = byPath.get(path);
    if (!file) {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": file.type }).end(Buffer.from(file.content));
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, origin: `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}` });
    }),
  );
}

describe("menu sheet in a real browser", () => {
  let browser: Browser;

  beforeAll(async () => {
    const executablePath = CHROME_CANDIDATES.find((path) => {
      try {
        readFileSync(path);
        return true;
      } catch {
        return false;
      }
    });
    if (!executablePath) throw new Error("No Chrome binary found; set CHROME_PATH");
    browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
  });

  for (const basePath of [undefined, "/sub/"] as const) {
    it(`opens and closes at ${basePath ?? "/"} with no 404 and no page error`, async () => {
      const files = await render(basePath);
      const { server, origin } = await serve(files, basePath ?? "/");
      const page = await browser.newPage();
      const failures: string[] = [];
      page.on("response", (response) => {
        if (response.status() === 404) failures.push(`404 ${response.url()}`);
      });
      page.on("pageerror", (error) => failures.push(`pageerror ${String(error)}`));
      try {
        await page.setViewport({ width: 390, height: 844 });
        await page.goto(`${origin}${basePath ?? "/"}`, { waitUntil: "networkidle0" });
        const button = await page.waitForSelector(".site-menu-button");
        await button!.click();
        await page.waitForSelector(".site-sheet");
        expect(await button!.evaluate((node) => node.getAttribute("aria-expanded"))).toBe("true");
        await page.keyboard.press("Escape");
        await page.waitForFunction(() => document.querySelector(".site-sheet") === null);
        expect(await page.evaluate(() => document.activeElement?.className)).toContain("site-menu-button");
        await button!.click();
        await page.waitForSelector(".site-sheet");
        const close = await page.$(".site-sheet button");
        await close!.click();
        await page.waitForFunction(() => document.querySelector(".site-sheet") === null);
        expect(await page.evaluate(() => document.activeElement?.className)).toContain("site-menu-button");
        expect(failures).toEqual([]);
      } finally {
        await page.close();
        server.close();
      }
    }, 60_000);
  }
});
