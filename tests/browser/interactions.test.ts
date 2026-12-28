/**
 * Interaction browser tests: the built release, served on 127.0.0.1 and driven in headless Chrome at
 * 390x844 and 1280x800, exercising every stateful section component the way a visitor does — keyboard,
 * hash, dialogs, galleries and a declared form against a local fake `/api`. Each page fails on a 404, a
 * page error, or a console error carrying a hydration/uncaught marker. Runs in the CI `browser` job with
 * the preinstalled Chrome; locally it needs `pnpm build` first and a Chrome binary (`CHROME_PATH` or a
 * standard location).
 *
 * `CASES` is the coverage contract: `coverage.test.ts` scans `src/react/components` for stateful components
 * (`useState`/`useReducer`) and fails when one has no case here, so a new interactive component cannot
 * ship without a browser case. `DeclaredForm` (in `src/react`) and `FloatingContact` (stateless) are
 * listed too because they are exercised here.
 */
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import puppeteer, { type Browser, type Page } from "puppeteer-core";

export const CASES = [
  "AlbumGrid",
  "ContactSection",
  "ContactSectionConnected",
  "ContactTabs",
  "ContactTabsAdvanced",
  "DeclaredForm",
  "FaqAccordion",
  "FloatingContact",
  "HeroCarousel",
  "ItemShowcase",
  "MediaGallery",
  "MenuDisplay",
  "MenuList",
  "PhotoGallery",
  "SectionDialog",
] as const;

const ROOT = join(__dirname, "..", "..");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((path): path is string => Boolean(path));

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const;

const image = (color: string): string =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9'%3E` +
  `%3Crect width='16' height='9' fill='${color}'/%3E%3C/svg%3E`;
const IMG = image("%237c3aed");
const IMG_ALT = image("%23059669");

interface ReleaseFile {
  readonly path: string;
  readonly content: Uint8Array;
  readonly type: string;
}

interface Submission {
  readonly path: string;
  readonly body: unknown;
  readonly attestation: string | undefined;
  readonly tenantHost: string | undefined;
}

const submissions: Submission[] = [];

type JsonRecord = Record<string, unknown>;

function section(id: string, type: string, props: JsonRecord): JsonRecord {
  return { id, type, props };
}

function page(id: string, route: string, sections: JsonRecord[]): JsonRecord {
  return { id, title: id, route, layoutId: "site", sections };
}

function tab(id: string, label: string, text: string): JsonRecord {
  return {
    id,
    label,
    sections: [section(`${id}-text`, "MarkdownPage", { content: text })],
  };
}

const contactFields = [
  { name: "name", label: "Name", type: "text", required: true },
  { name: "email", label: "Email", type: "email" },
];

const PAGES: JsonRecord[] = [
  page("home", "/", [
    section("hero-manual", "HeroCarousel", {
      slides: [
        { desktopImage: IMG, alt: "Slide one" },
        { desktopImage: IMG_ALT, alt: "Slide two" },
        { desktopImage: IMG, alt: "Slide three" },
      ],
      autoplay: false,
      arrows: true,
      dots: true,
      height: "40vh",
    }),
    section("hero-auto", "HeroCarousel", {
      slides: [
        { desktopImage: IMG_ALT, alt: "Auto one" },
        { desktopImage: IMG, alt: "Auto two" },
      ],
      autoplay: true,
      interval: 300,
      arrows: false,
      dots: false,
      height: "30vh",
    }),
    section("floating", "FloatingContact", {
      href: "https://example.test/contact",
      label: "Contact us",
      icon: "mail",
    }),
    section("showcase", "ItemShowcase", {
      heading: "Showcase",
      fieldMap: { title: "name", description: "about", group: "kind", image: "picture" },
      items: [
        { name: "One", about: "First details", kind: "First", picture: IMG },
        { name: "Two", about: "Second details", kind: "Second", picture: IMG_ALT },
      ],
    }),
  ]),
  page("faq", "/faq", [
    section("faq", "FaqAccordion", {
      heading: "Questions",
      items: [
        { question: "First question?", answer: "First answer." },
        { question: "Second question?", answer: "Second answer." },
      ],
    }),
  ]),
  page("contact-tabs", "/contact-tabs", [
    section("tabs", "ContactTabs", {
      leaveMessage: "Leave this form?",
      tabs: [
        tab("alpha", "Alpha", "Alpha panel text"),
        tab("beta", "Beta", "Beta panel text"),
        tab("gamma", "Gamma", "Gamma panel text"),
      ],
    }),
  ]),
  page("advanced-tabs", "/advanced-tabs", [
    section("advanced", "ContactTabsAdvanced", {
      tabs: [
        tab("one", "One", "One panel text"),
        tab("two", "Two", "Two panel text"),
        tab("three", "Three", "Three panel text"),
      ],
    }),
  ]),
  page("menu-list", "/menu-list", [
    section("menu-list", "MenuList", {
      heading: "Menu",
      tabs: [
        { label: "Starters", value: "starters" },
        { label: "Mains", value: "mains" },
        { label: "Desserts", value: "desserts" },
      ],
      items: [
        { group: "starters", name: "Soup", price: 9 },
        { group: "mains", name: "Stew", price: 19 },
        { group: "desserts", name: "Cake", price: 7 },
      ],
    }),
  ]),
  page("dialog", "/dialog", [
    section("dialog", "SectionDialog", {
      triggerLabel: "Open booking",
      title: "Booking",
      closeLabel: "Close booking",
      hash: "booking-dialog",
      sections: [section("dialog-text", "MarkdownPage", { content: "Dialog body text" })],
    }),
  ]),
  page("album", "/album", [
    section("album", "AlbumGrid", {
      heading: "Albums",
      previewLabel: "Preview cover",
      items: [{ id: "album-1", name: "First album", cover: IMG, link: "https://example.test/album" }],
    }),
  ]),
  page("menu-display", "/menu-display", [
    section("menu-display", "MenuDisplay", {
      pages: [
        { front: IMG, back: IMG_ALT },
        { front: IMG_ALT, back: IMG },
      ],
      frontLabel: "Show front",
      backLabel: "Show back",
      fullscreenLabel: "Fullscreen",
    }),
  ]),
  page("media", "/media", [
    section("media", "MediaGallery", {
      heading: "Media",
      items: [{ title: "Sample video", poster: IMG, videoUrl: "/embed.html" }],
    }),
  ]),
  page("photos", "/photos", [
    section("photos", "PhotoGallery", {
      initialVisibleCount: 2,
      sections: [
        {
          title: "Gallery",
          images: [1, 2, 3, 4, 5].map((n) => ({ src: n % 2 ? IMG : IMG_ALT, alt: `Photo ${n}` })),
        },
      ],
    }),
  ]),
  page("contact-sections", "/contact-sections", [
    section("plain-contact", "ContactSection", {
      heading: "Plain contact",
      fields: contactFields,
      submitLabel: "Send plain",
    }),
    section("connected-contact", "ContactSectionConnected", {
      heading: "Connected contact",
      fields: contactFields,
      submitLabel: "Send connected",
    }),
  ]),
  page("form", "/form", [
    section("booking", "DeclaredForm", {
      name: "booking",
      heading: "Book a table",
      submitLabel: "Book",
      successMessage: "Booking received. See you soon!",
      suggestions: { notes: ["Birthday"] },
    }),
  ]),
];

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
  // Keep the fixture chrome; replace its pages with one page per interaction and drop anything that
  // would load a file the release does not ship (fixture media, tag manager, stale nav targets).
  document.site.nav = [{ label: "Home", href: "/" }];
  document.site.menuLinks = [];
  document.site.redirects = [];
  document.site.robotsDisallow = [];
  document.site.image = { url: IMG, alt: "Synthetic venue banner" };
  delete document.site.tagManager;
  // The CI run with `SDK_TEST_MOTION=standard` repeats every case with the motion preset switched on.
  if (process.env.SDK_TEST_MOTION) document.site.theme = { motion: process.env.SDK_TEST_MOTION };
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
    // Naming the API headers is what turns the page's declared forms into same-origin `/api` calls,
    // which the local server below answers as a fake API.
    apiHeaders: { attestation: "x-test-attestation", tenantHost: "x-test-tenant-host" },
  });
  if (!result.ok || !result.files) throw new Error(JSON.stringify(result.problems));
  return result.files;
}

const FORM_DEFINITION = {
  name: "booking",
  description: "Booking form",
  input: {
    type: "object",
    properties: {
      name: { fieldType: "text", label: "Name" },
      email: { fieldType: "text", format: "email", label: "Email" },
      notes: { fieldType: "textarea", label: "Notes" },
    },
    required: ["name"],
  },
  requiresConfirmation: false,
  options: {},
};

function serve(files: readonly ReleaseFile[]): Promise<{ server: Server; origin: string }> {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const json = (status: number, body: unknown): void => {
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    };
    if (url.pathname === "/api/forms/contact" && request.method === "GET") {
      json(200, { ...FORM_DEFINITION, name: "contact", description: "Contact form" });
      return;
    }
    if (url.pathname === "/api/forms/booking" && request.method === "GET") {
      json(200, FORM_DEFINITION);
      return;
    }
    if (url.pathname === "/api/forms/booking/submit" && request.method === "POST") {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        submissions.push({
          path: url.pathname,
          body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown,
          attestation: request.headers["x-test-attestation"] as string | undefined,
          tenantHost: request.headers["x-test-tenant-host"] as string | undefined,
        });
        json(201, { id: "submission-1" });
      });
      return;
    }
    if (url.pathname === "/embed.html") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<title>Embed</title>Embedded video");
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

const attrOf = (page: Page, selector: string, name: string): Promise<string | null> =>
  page.$eval(selector, (node, attribute) => node.getAttribute(attribute), name).catch(() => null);

const textOf = (page: Page, selector: string): Promise<string> =>
  page.$eval(selector, (node) => node.textContent ?? "").catch(() => "");

const exists = async (page: Page, selector: string): Promise<boolean> => (await page.$(selector)) !== null;

async function clickText(page: Page, scope: string, text: string): Promise<void> {
  const clicked = await page.$$eval(
    `${scope} button`,
    (buttons, wanted) => {
      const button = buttons.find((candidate) => (candidate.textContent ?? "").trim() === wanted);
      if (!button) return false;
      (button as HTMLButtonElement).click();
      return true;
    },
    text,
  );
  if (!clicked) throw new Error(`No button with text "${text}" inside ${scope}`);
}

describe("section interactions in a real browser", () => {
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

  async function withPage(
    viewport: (typeof VIEWPORTS)[number],
    run: (page: Page) => Promise<void>,
    options: { reducedMotion?: boolean } = {},
  ): Promise<void> {
    const page = await browser.newPage();
    const failures: string[] = [];
    page.on("response", (response) => {
      if (response.status() === 404) failures.push(`404 ${response.url()}`);
    });
    page.on("pageerror", (error) => failures.push(`pageerror ${String(error)}`));
    page.on("console", (message) => {
      const text = message.text();
      if (message.type() === "error" && (text.includes("CMS_HYDRATION_MISMATCH") || text.includes("CMS_UNCAUGHT"))) {
        failures.push(`console.error ${text}`);
      }
    });
    try {
      await page.setViewport(viewport);
      if (options.reducedMotion) {
        await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      }
      await run(page);
      expect(failures).toEqual([]);
    } finally {
      await page.close();
    }
  }

  async function open(page: Page, path: string): Promise<void> {
    await page.goto(`${origin}${path}`, { waitUntil: "networkidle0" });
    // Hydration finishes just after load; give the runtime a beat before sending input.
    await sleep(250);
  }

  /** The selected tab of a tablist section, once focus and selection settle on it. */
  async function expectTab(page: Page, sectionId: string, tabId: string): Promise<void> {
    await poll(
      `tab ${tabId} selected`,
      async () => (await attrOf(page, `#${sectionId}-tab-${tabId}`, "aria-selected")) === "true",
    );
    expect(await page.evaluate(() => document.activeElement?.id)).toBe(`${sectionId}-tab-${tabId}`);
  }

  for (const viewport of VIEWPORTS) {
    describe(`at ${viewport.width}x${viewport.height}`, () => {
      it("FaqAccordion toggles with Enter and Space, independently", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/faq");
          const buttons = '[data-section-id="faq"] button[aria-expanded]';
          await page.waitForSelector(buttons);
          const expanded = async (index: number): Promise<string | null> =>
            page.$$eval(buttons, (nodes, i) => nodes[i]?.getAttribute("aria-expanded") ?? null, index);
          const panelHidden = async (index: number): Promise<boolean> =>
            page.$$eval(
              buttons,
              (nodes, i) => {
                const panelId = nodes[i]?.getAttribute("aria-controls");
                return panelId ? Boolean(document.getElementById(panelId)?.hidden ?? true) : true;
              },
              index,
            );

          expect(await expanded(0)).toBe("false");
          expect(await panelHidden(0)).toBe(true);
          await page.focus(`${buttons}`);
          await page.keyboard.press("Enter");
          await poll("first answer expanded", async () => (await expanded(0)) === "true");
          expect(await panelHidden(0)).toBe(false);
          expect(await textOf(page, '[data-section-id="faq"]')).toContain("First answer.");

          await page.keyboard.press("Space");
          await poll("first answer collapsed", async () => (await expanded(0)) === "false");
          expect(await panelHidden(0)).toBe(true);

          const handles = await page.$$(buttons);
          await handles[1]?.focus();
          await page.keyboard.press("Space");
          await poll("second answer expanded", async () => (await expanded(1)) === "true");
          expect(await expanded(0)).toBe("false");
        });
      }, 60_000);

      it("ContactTabs follows arrows, Home and End, and syncs the hash", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/contact-tabs#beta");
          await page.waitForSelector("#tabs-tab-beta");
          await poll(
            "hash tab selected",
            async () => (await attrOf(page, "#tabs-tab-beta", "aria-selected")) === "true",
          );
          expect(await textOf(page, "#tabs-panel-beta")).toContain("Beta panel text");

          await page.focus("#tabs-tab-beta");
          await page.keyboard.press("ArrowRight");
          await expectTab(page, "tabs", "gamma");
          expect(await page.evaluate(() => window.location.hash)).toBe("#gamma");
          expect(await textOf(page, "#tabs-panel-gamma")).toContain("Gamma panel text");

          await page.keyboard.press("ArrowRight");
          await expectTab(page, "tabs", "alpha");
          await page.keyboard.press("End");
          await expectTab(page, "tabs", "gamma");
          await page.keyboard.press("Home");
          await expectTab(page, "tabs", "alpha");
          expect(await page.evaluate(() => window.location.hash)).toBe("#alpha");
          await page.keyboard.press("ArrowLeft");
          await expectTab(page, "tabs", "gamma");
          await page.keyboard.press("ArrowUp");
          await expectTab(page, "tabs", "beta");
          await page.keyboard.press("ArrowDown");
          await expectTab(page, "tabs", "gamma");
        });
      }, 60_000);

      it("ContactTabsAdvanced follows arrows, Home and End without touching the hash", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/advanced-tabs");
          await page.waitForSelector("#advanced-tab-one");
          await page.focus("#advanced-tab-one");
          await page.keyboard.press("ArrowRight");
          await expectTab(page, "advanced", "two");
          expect(await textOf(page, "#advanced-panel-two")).toContain("Two panel text");
          await page.keyboard.press("End");
          await expectTab(page, "advanced", "three");
          await page.keyboard.press("Home");
          await expectTab(page, "advanced", "one");
          await page.keyboard.press("ArrowLeft");
          await expectTab(page, "advanced", "three");
          expect(await page.evaluate(() => window.location.hash)).toBe("");
        });
      }, 60_000);

      it("MenuList follows arrows, Home and End across its tabs", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/menu-list");
          await page.waitForSelector("#menu-list-tab-0");
          expect(await textOf(page, "#menu-list-panel")).toContain("Soup");
          await page.focus("#menu-list-tab-0");
          await page.keyboard.press("ArrowRight");
          await expectTab(page, "menu-list", "1");
          expect(await textOf(page, "#menu-list-panel")).toContain("Stew");
          await page.keyboard.press("End");
          await expectTab(page, "menu-list", "2");
          expect(await textOf(page, "#menu-list-panel")).toContain("Cake");
          await page.keyboard.press("Home");
          await expectTab(page, "menu-list", "0");
          await page.keyboard.press("ArrowLeft");
          await expectTab(page, "menu-list", "2");
          expect(await page.evaluate(() => window.location.hash)).toBe("");
        });
      }, 60_000);

      it("SectionDialog opens by trigger and by hash, and Escape returns focus", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/dialog");
          const trigger = '[data-section-id="dialog"] button[aria-haspopup="dialog"]';
          await page.waitForSelector(trigger);
          await page.click(trigger);
          await page.waitForSelector('[data-section-id="dialog"] dialog[open]');
          expect(await textOf(page, '[data-section-id="dialog"] dialog[open]')).toContain("Dialog body text");
          // Focus moves into the native modal: its first focusable element is the close button.
          expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))).toBe("Close booking");

          await page.keyboard.press("Escape");
          // Wait for the element to leave the DOM: `open` drops at once, the close handler runs on the `close` event.
          await poll("dialog closed", async () => !(await exists(page, '[data-section-id="dialog"] dialog')));
          expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe("Open booking");

          await page.evaluate(() => {
            window.location.hash = "booking-dialog";
          });
          await page.waitForSelector('[data-section-id="dialog"] dialog[open]');
          await page.keyboard.press("Escape");
          await poll("hash dialog closed", async () => !(await exists(page, '[data-section-id="dialog"] dialog')));
          expect(await page.evaluate(() => window.location.hash)).toBe("");
          expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe("Open booking");
        });
      }, 60_000);

      it("AlbumGrid preview opens and closes with Escape and its close button", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/album");
          await page.waitForSelector('[data-section-id="album"]');
          await clickText(page, '[data-section-id="album"]', "Preview cover");
          await page.waitForSelector('[data-section-id="album"] dialog[open]');
          expect(await attrOf(page, '[data-section-id="album"] dialog[open]', "aria-label")).toBe("First album");

          await page.keyboard.press("Escape");
          await poll("preview closed", async () => !(await exists(page, '[data-section-id="album"] dialog')));

          await clickText(page, '[data-section-id="album"]', "Preview cover");
          await page.waitForSelector('[data-section-id="album"] dialog[open] button[aria-label="Close"]');
          await page.click('[data-section-id="album"] dialog[open] button[aria-label="Close"]');
          await poll("preview closed by button", async () => !(await exists(page, '[data-section-id="album"] dialog')));
        });
      }, 60_000);

      it("MenuDisplay pages with arrows, flips, and closes fullscreen with Escape", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/menu-display");
          const scope = '[data-section-id="menu-display"]';
          await page.waitForSelector(scope);
          expect(await textOf(page, scope)).toContain("1 / 2");

          await page.focus(scope);
          await page.keyboard.press("ArrowRight");
          await poll("second menu page", async () => (await textOf(page, scope)).includes("2 / 2"));
          await page.keyboard.press("ArrowRight");
          await sleep(150);
          expect(await textOf(page, scope)).toContain("2 / 2");
          await page.keyboard.press("ArrowLeft");
          await poll("first menu page", async () => (await textOf(page, scope)).includes("1 / 2"));

          await clickText(page, scope, "Show back");
          await poll("menu back shown", async () =>
            ((await attrOf(page, `${scope} img`, "alt")) ?? "").includes("(back)"),
          );
          await clickText(page, scope, "Show front");
          await poll(
            "menu front shown",
            async () => !((await attrOf(page, `${scope} img`, "alt")) ?? "").includes("(back)"),
          );

          await clickText(page, scope, "Fullscreen");
          await page.waitForSelector(`${scope} dialog[aria-label="Menu fullscreen"]`);
          await page.keyboard.press("Escape");
          await poll("fullscreen closed", async () => !(await exists(page, `${scope} dialog[open]`)));
        });
      }, 60_000);

      it("MediaGallery swaps the poster for an iframe on play and moves focus to it", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/media");
          const play = '[data-section-id="media"] button[aria-label="Play Sample video"]';
          await page.waitForSelector(play);
          expect(await exists(page, '[data-section-id="media"] iframe')).toBe(false);
          await page.click(play);
          await page.waitForSelector('[data-section-id="media"] iframe');
          expect(await attrOf(page, '[data-section-id="media"] iframe', "src")).toBe("/embed.html");
          expect(await attrOf(page, '[data-section-id="media"] iframe', "title")).toBe("Sample video");
          expect(await exists(page, play)).toBe(false);
          // Focus should move to the iframe
          await poll(
            "focus moved to iframe",
            async () => (await page.evaluate(() => document.activeElement?.tagName)) === "IFRAME",
          );
        });
      }, 60_000);

      it("PhotoGallery reveals more photos on demand and moves focus to first new photo", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/photos");
          const scope = '[data-section-id="photos"]';
          await page.waitForSelector(`${scope} img`);
          const count = async (): Promise<number> => (await page.$$(`${scope} img`)).length;
          expect(await count()).toBe(2);
          await clickText(page, scope, "Show more");
          await poll("four photos", async () => (await count()) === 4);
          // Focus should be on the first newly revealed photo (third photo)
          await poll(
            "focus moved to third photo",
            async () => (await page.evaluate(() => document.activeElement?.getAttribute("alt"))) === "Photo 3",
          );
          await clickText(page, scope, "Show more");
          await poll("five photos", async () => (await count()) === 5);
          // Focus should be on the fifth photo now
          await poll(
            "focus moved to fifth photo",
            async () => (await page.evaluate(() => document.activeElement?.getAttribute("alt"))) === "Photo 5",
          );
          const labels = await page.$$eval(`${scope} button`, (buttons) =>
            buttons.map((button) => (button.textContent ?? "").trim()),
          );
          expect(labels).not.toContain("Show more");
        });
      }, 60_000);

      it("HeroCarousel pages by arrows, dots and keys, autoplays, and FloatingContact links out", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/");
          const manual = '[data-section-id="hero-manual"]';
          const slideLabel = async (scope: string): Promise<string | null> =>
            attrOf(page, `${scope} [aria-roledescription="slide"]`, "aria-label");
          await page.waitForSelector(manual);
          expect(await slideLabel(manual)).toBe("Slide 1 of 3");

          // The autoplaying carousel advances on its own interval.
          await poll(
            "autoplay advance",
            async () => (await slideLabel('[data-section-id="hero-auto"]')) === "Slide 2 of 2",
          );

          await page.click(`${manual} button[aria-label="Next slide"]`);
          await poll("second slide", async () => (await slideLabel(manual)) === "Slide 2 of 3");
          await page.click(`${manual} button[aria-label="Go to slide 3"]`);
          await poll("third slide", async () => (await slideLabel(manual)) === "Slide 3 of 3");
          expect(await attrOf(page, `${manual} button[aria-label="Go to slide 3"]`, "aria-selected")).toBe("true");
          await page.click(`${manual} button[aria-label="Previous slide"]`);
          await poll("back to second slide", async () => (await slideLabel(manual)) === "Slide 2 of 3");

          await page.focus(manual);
          await page.keyboard.press("ArrowRight");
          await poll("key to third slide", async () => (await slideLabel(manual)) === "Slide 3 of 3");
          await page.keyboard.press("ArrowLeft");
          await poll("key to second slide", async () => (await slideLabel(manual)) === "Slide 2 of 3");

          const floating = '[data-section-id="floating"]';
          expect(await attrOf(page, floating, "href")).toBe("https://example.test/contact");
          expect(await attrOf(page, floating, "aria-label")).toBe("Contact us");
          expect(await attrOf(page, floating, "target")).toBe("_blank");
          expect(await attrOf(page, floating, "rel")).toContain("noopener");
        });
      }, 60_000);

      it("HeroCarousel does not autoplay under reduced motion", async () => {
        await withPage(
          viewport,
          async (page) => {
            await open(page, "/");
            const auto = '[data-section-id="hero-auto"]';
            await page.waitForSelector(auto);
            await poll(
              "reduced motion detected",
              async () => (await attrOf(page, auto, "data-reduced-motion")) === "true",
            );
            // Several autoplay intervals pass with no advance.
            await sleep(1_100);
            expect(await attrOf(page, `${auto} [aria-roledescription="slide"]`, "aria-label")).toBe("Slide 1 of 2");
            // Manual navigation still works.
            await page.click('[data-section-id="hero-manual"] button[aria-label="Next slide"]');
            await poll(
              "manual advance under reduced motion",
              async () =>
                (await attrOf(page, '[data-section-id="hero-manual"] [aria-roledescription="slide"]', "aria-label")) ===
                "Slide 2 of 3",
            );
          },
          { reducedMotion: true },
        );
      }, 60_000);

      it("ItemShowcase pages tabs, carousel slides and details", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/");
          const scope = '[data-section-id="showcase"]';
          await page.waitForSelector(scope);
          const tabs = await page.$$(`${scope} [role="tab"]`);
          expect(tabs).toHaveLength(2);
          await tabs[1]!.click();
          await poll("showcase tab panel", async () =>
            (await textOf(page, `${scope} [role="tabpanel"]`)).includes("Two"),
          );

          await page.click(`${scope} button[aria-label="Next image"]`);
          await poll(
            "showcase slide",
            async () =>
              (await attrOf(page, `${scope} [aria-roledescription="slide"]`, "aria-label")) === "Slide 2 of 2",
          );

          await clickText(page, scope, "Details");
          await poll(
            "showcase disclosure",
            async () => (await attrOf(page, `${scope} button[aria-expanded]`, "aria-expanded")) === "true",
          );
        });
      }, 60_000);

      it("ContactSection and ContactSectionConnected draw the declared contact form", async () => {
        await withPage(viewport, async (page) => {
          await open(page, "/contact-sections");
          // Both sections name no form, so both ask for `contact`. The submit flows are covered by
          // contact-forms.test.ts.
          for (const [sectionId, label] of [
            ["plain-contact", "Send plain"],
            ["connected-contact", "Send connected"],
          ] as const) {
            await page.waitForSelector(`#${sectionId}-name`, { timeout: 10_000 });
            expect(await textOf(page, `[data-section-id="${sectionId}"] button[type="submit"]`)).toBe(label);
          }
        });
      }, 60_000);

      it("DeclaredForm loads its definition and submits to the local fake API", async () => {
        await withPage(viewport, async (page) => {
          const before = submissions.length;
          await open(page, "/form");
          await page.waitForSelector("#field-name", { timeout: 10_000 });
          await page.type("#field-name", "Ada");
          await page.type("#field-email", "ada@example.test");
          await clickText(page, '[data-form="booking"]', "Birthday");
          await page.click('[data-form="booking"] button[type="submit"]');
          await page.waitForSelector('[data-form-status="sent"]', { timeout: 10_000 });
          expect(await textOf(page, '[data-form-status="sent"]')).toContain("Booking received. See you soon!");

          expect(submissions.length).toBe(before + 1);
          const submission = submissions[submissions.length - 1];
          expect(submission?.path).toBe("/api/forms/booking/submit");
          expect(submission?.body).toEqual({
            input: { name: "Ada", email: "ada@example.test", notes: "Birthday" },
          });
          expect(submission?.attestation).toBe("local-browser");
          expect(submission?.tenantHost).toBe("127.0.0.1");
        });
      }, 60_000);
    });
  }
});
