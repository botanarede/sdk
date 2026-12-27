/**
 * Dispatch browser tests: the built release, served on 127.0.0.1 and driven in
 * headless Chrome, exercising every component that declares a behaviour. A
 * RadarSection click navigates through the static handler, two
 * ContactTabsAdvanced sections in one group stay in sync through the tab-sync
 * event, and a connected contact submit shows the toast. Every dispatch must
 * succeed: a failed one logs a `[botanarede] behavior dispatch failed` warning, and
 * each page fails if that warning appears. Synthetic data only.
 */
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import puppeteer, { type Browser, type Page } from "puppeteer-core";

export const CASES = ["ContactSectionConnected", "ContactTabsAdvanced", "RadarSection"] as const;

const ROOT = join(__dirname, "..", "..");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((path): path is string => Boolean(path));

type JsonRecord = Record<string, unknown>;

function section(id: string, type: string, props: JsonRecord): JsonRecord {
  return { id, type, props };
}

function page(id: string, route: string, sections: JsonRecord[]): JsonRecord {
  return { id, title: id, route, layoutId: "site", sections };
}

const tabs = (prefix: string) => [
  { id: "one", label: "One", sections: [section(`${prefix}-one-text`, "MarkdownPage", { content: "One panel text" })] },
  { id: "two", label: "Two", sections: [section(`${prefix}-two-text`, "MarkdownPage", { content: "Two panel text" })] },
];

const PAGES: JsonRecord[] = [
  page("home", "/", [section("home-text", "MarkdownPage", { content: "Home" })]),
  page("radar", "/radar", [
    section("radar", "RadarSection", {
      heading: "Radar",
      items: [{ id: "a1", slug: "sample-article", title: "Sample article", excerpt: "Synthetic excerpt." }],
    }),
  ]),
  page("sample-article", "/radar/sample-article", [
    section("article", "MarkdownPage", { content: "Sample article body" }),
  ]),
  page("tabs", "/tabs", [
    section("tabs-first", "ContactTabsAdvanced", { tabGroupId: "shared-group", tabs: tabs("first") }),
    section("tabs-second", "ContactTabsAdvanced", { tabGroupId: "shared-group", tabs: tabs("second") }),
  ]),
  page("contact", "/contact", [
    section("connected-contact", "ContactSectionConnected", {
      heading: "Connected contact",
      form: "contact",
      submitLabel: "Send connected",
    }),
  ]),
];

const CONTACT_DEFINITION = {
  name: "contact",
  description: "Contact form",
  input: { type: "object", properties: { name: { fieldType: "text", label: "Name" } }, required: ["name"] },
  requiresConfirmation: false,
  options: {},
};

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
    site: JsonRecord;
    tenant: JsonRecord & { tenantId: string };
  };
  document.site.nav = [{ label: "Home", href: "/" }];
  document.site.menuLinks = [];
  document.site.redirects = [];
  document.site.robotsDisallow = [];
  delete document.site.tagManager;
  document.tenant.pages = PAGES;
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
    // Naming the API headers makes the page's declared forms same-origin `/api` calls, answered by the fake below.
    apiHeaders: { attestation: "x-test-attestation", tenantHost: "x-test-tenant-host" },
  });
  if (!result.ok || !result.files) throw new Error(JSON.stringify(result.problems));
  return result.files;
}

function serve(files: readonly ReleaseFile[]): Promise<{ server: Server; origin: string }> {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname === "/api/forms/contact" && request.method === "GET") {
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(CONTACT_DEFINITION));
      return;
    }
    if (url.pathname === "/api/forms/contact/submit" && request.method === "POST") {
      request.resume();
      request.on("end", () => {
        response.writeHead(201, { "content-type": "application/json" }).end(JSON.stringify({ id: "submission-1" }));
      });
      return;
    }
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

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function poll(description: string, check: () => Promise<boolean>, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${description}`);
    await sleep(50);
  }
}

describe("behaviour dispatch in a real browser", () => {
  let browser: Browser;
  let server: Server;
  let origin: string;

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
    ({ server, origin } = await serve(await render()));
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    server?.close();
  });

  async function withPage(run: (page: Page) => Promise<void>): Promise<void> {
    const page = await browser.newPage();
    const failures: string[] = [];
    page.on("response", (response) => {
      if (response.status() === 404) failures.push(`404 ${response.url()}`);
    });
    page.on("pageerror", (error) => failures.push(`pageerror ${String(error)}`));
    page.on("console", (message) => {
      const text = message.text();
      if (text.includes("[botanarede] behavior dispatch failed")) failures.push(`dispatch warning ${text}`);
      if (message.type() === "error" && (text.includes("CMS_HYDRATION_MISMATCH") || text.includes("CMS_UNCAUGHT"))) {
        failures.push(`console.error ${text}`);
      }
    });
    try {
      await page.setViewport({ width: 1280, height: 800 });
      await run(page);
      // Every dispatch result was ok: no failure warning reached the console.
      expect(failures).toEqual([]);
    } finally {
      await page.close();
    }
  }

  async function open(page: Page, path: string): Promise<void> {
    await page.goto(`${origin}${path}`, { waitUntil: "networkidle0" });
    await sleep(250);
  }

  it("RadarSection card is a real link and its click navigates", async () => {
    await withPage(async (page) => {
      await open(page, "/radar");
      const href = await page.$eval('[data-section-id="radar"] a', (node) => node.getAttribute("href"));
      expect(href).toBe("/radar/sample-article");
      await Promise.all([
        page.waitForNavigation({ waitUntil: "networkidle0" }),
        page.click('[data-section-id="radar"] a'),
      ]);
      expect(new URL(page.url()).pathname).toBe("/radar/sample-article");
      await poll("article body", async () =>
        page.evaluate(() => document.body.textContent?.includes("Sample article body") ?? false),
      );
    });
  });

  it("two ContactTabsAdvanced sections in one group stay in sync", async () => {
    await withPage(async (page) => {
      await open(page, "/tabs");
      await page.click("#tabs-first-tab-two");
      await poll("second section follows the first", async () =>
        page.evaluate(() => document.getElementById("tabs-second-tab-two")?.getAttribute("aria-selected") === "true"),
      );
      const selected = await page.evaluate(() =>
        ["tabs-first", "tabs-second"].map(
          (id) => document.querySelector(`[data-section-id="${id}"] [role="tab"][aria-selected="true"]`)?.id,
        ),
      );
      expect(selected).toEqual(["tabs-first-tab-two", "tabs-second-tab-two"]);
    });
  });

  it("ContactSectionConnected submit shows the toast", async () => {
    await withPage(async (page) => {
      await open(page, "/contact");
      await page.waitForSelector("#connected-contact-name");
      await page.type("#connected-contact-name", "Synthetic Visitor");
      await page.click('[data-section-id="connected-contact"] button[type="submit"]');
      await poll("success toast", async () =>
        page.evaluate(
          () =>
            document.querySelector(".cms-toast[data-severity='success'] .cms-toast-message")?.textContent ===
            "Message sent successfully!",
        ),
      );
    });
  });
});
