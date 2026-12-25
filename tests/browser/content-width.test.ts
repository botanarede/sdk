/**
 * Page content width in a real browser: the built release is served on 127.0.0.1 and driven in headless Chrome. With
 * `site.theme.layout.contentWidth` 1508, `<main>` is 1508 px wide and centred in a 1920 px window while the header and the
 * footer span it, and at 390 px it is the window width minus 2rem; the page never scrolls sideways. Without the key
 * `<main>` spans the window. Runs in the CI `browser` job; locally it needs `pnpm build` first and a Chrome binary
 * (`CHROME_PATH` or a standard location).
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

type JsonRecord = Record<string, unknown>;

async function render(contentWidth: number | undefined): Promise<readonly ReleaseFile[]> {
  const engine = (await import(join(ROOT, "dist/react/render/engine/index.mjs"))) as {
    renderRelease: (input: unknown) => { ok: boolean; files?: readonly ReleaseFile[]; problems?: unknown };
    canonicalJson: (value: unknown) => string;
    sha256Hex: (text: string) => string;
  };
  const assets = (await import(join(ROOT, "dist/react/render/engine/assets.mjs"))) as { ENGINE_ASSETS: unknown };
  const document = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/render/tenant-a.json"), "utf8")) as {
    site: JsonRecord;
    tenant: JsonRecord & { tenantId: string };
  };
  document.site.nav = [{ label: "Home", href: "/" }];
  document.site.menuLinks = [];
  document.site.redirects = [];
  document.site.robotsDisallow = [];
  delete document.site.tagManager;
  document.site.theme = contentWidth === undefined ? {} : { layout: { contentWidth } };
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
  });
  if (!result.ok || !result.files) throw new Error(JSON.stringify(result.problems));
  return result.files;
}

function serve(files: readonly ReleaseFile[]): Promise<{ server: Server; origin: string }> {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const server = createServer((request, response) => {
    let path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
    if (path === "/") path = "/index.html";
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

interface Boxes {
  readonly main: { x: number; width: number };
  readonly header: { x: number; width: number };
  readonly footer: { x: number; width: number } | null;
  readonly overflow: boolean;
}

describe("page content width in a real browser", () => {
  let browser: Browser;
  const servers: Server[] = [];
  let withWidth = "";
  let without = "";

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
    const a = await serve(await render(1508));
    const b = await serve(await render(undefined));
    servers.push(a.server, b.server);
    withWidth = a.origin;
    without = b.origin;
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    for (const server of servers) server.close();
  });

  async function measure(origin: string, width: number): Promise<Boxes> {
    const tab = await browser.newPage();
    try {
      await tab.setViewport({ width, height: 900 });
      await tab.goto(`${origin}/`, { waitUntil: "load" });
      return await tab.evaluate(() => {
        const box = (selector: string) => {
          const node = document.querySelector(selector);
          if (!node) return null;
          const rect = node.getBoundingClientRect();
          return { x: rect.x, width: rect.width };
        };
        return {
          main: box("main")!,
          header: box(".site-header")!,
          footer: box("footer"),
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        };
      });
    } finally {
      await tab.close();
    }
  }

  it("is 1508 px wide and centred at 1920 px while the header and footer span the window", async () => {
    const boxes = await measure(withWidth, 1920);
    expect(boxes.main.width).toBe(1508);
    expect(boxes.main.x).toBe((1920 - 1508) / 2);
    expect(boxes.header.width).toBe(1920);
    expect(boxes.footer?.width).toBe(1920);
    expect(boxes.overflow).toBe(false);
  });

  it("is the window width minus 2rem at 390 px and the page does not scroll sideways", async () => {
    const boxes = await measure(withWidth, 390);
    expect(boxes.main.width).toBe(390 - 32);
    expect(boxes.main.x).toBe(16);
    expect(boxes.overflow).toBe(false);
  });

  it("spans the window without the key", async () => {
    const boxes = await measure(without, 1920);
    expect(boxes.main.width).toBe(1920);
    expect(boxes.main.x).toBe(0);
  });
});
