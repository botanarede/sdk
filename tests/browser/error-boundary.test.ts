/**
 * A section that throws in the browser is isolated: the placeholder replaces only that section and
 * the menu sheet keeps working. The page is the synthetic fixture; the failure is injected in the
 * browser only, by removing `matchMedia` before any script runs, so the hero carousel throws in its
 * effect after hydration while the server render stays valid.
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

async function render(): Promise<readonly ReleaseFile[]> {
  const engine = (await import(join(ROOT, "dist/react/render/engine/index.mjs"))) as {
    renderRelease: (input: unknown) => { ok: boolean; files?: readonly ReleaseFile[]; problems?: unknown };
    canonicalJson: (value: unknown) => string;
    sha256Hex: (text: string) => string;
  };
  const assets = (await import(join(ROOT, "dist/react/render/engine/assets.mjs"))) as { ENGINE_ASSETS: unknown };
  const document = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/render/tenant-a.json"), "utf8")) as {
    tenant: { tenantId: string; pages: { sections: { id: string; type: string; props?: unknown }[] }[] };
  };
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
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    let path = url.pathname;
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

describe("per-section error boundary in a real browser", () => {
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

  it("isolates the broken section and the menu sheet still opens", async () => {
    const files = await render();
    const { server, origin } = await serve(files);
    const page = await browser.newPage();
    const sectionErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") sectionErrors.push(message.text());
    });
    try {
      await page.evaluateOnNewDocument(() => {
        Object.defineProperty(window, "matchMedia", { value: undefined, configurable: true });
      });
      await page.setViewport({ width: 390, height: 844 });
      await page.goto(`${origin}/`, { waitUntil: "networkidle0" });
      const button = await page.waitForSelector(".site-menu-button");
      await button!.click();
      await page.waitForSelector(".site-sheet");
      expect(await button!.evaluate((node) => node.getAttribute("aria-expanded"))).toBe("true");
      expect(await page.$("[data-section-error]")).not.toBeNull();
      expect(sectionErrors.filter((text) => text.startsWith("CMS_SECTION_ERROR"))).toHaveLength(1);
      expect(sectionErrors.filter((text) => /CMS_UNCAUGHT|CMS_HYDRATION_MISMATCH/.test(text))).toHaveLength(0);
    } finally {
      await page.close();
      server.close();
    }
  }, 60_000);
});
