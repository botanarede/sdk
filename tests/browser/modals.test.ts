/**
 * Native modal browser tests: the built release, served on 127.0.0.1 and driven in headless Chrome at 390x844,
 * proves each native <dialog> (the menu sheet, SectionDialog, the AlbumGrid preview and the MenuDisplay fullscreen
 * viewer) is absent and covers nothing while closed, opens as a modal (`:modal`, top layer), locks the page scroll,
 * keeps Tab inside, closes by Escape and by its close button (and by a backdrop click where the dialog leaves a
 * backdrop), and returns focus to the control that opened it. Runs in the CI `browser` job with the preinstalled
 * Chrome; locally it needs `pnpm build` first and a Chrome binary (`CHROME_PATH` or a standard location).
 */
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import puppeteer, { type Browser, type ElementHandle, type Page } from "puppeteer-core";

const ROOT = join(__dirname, "..", "..");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((path): path is string => Boolean(path));

const image = (color: string): string =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9'%3E` +
  `%3Crect width='16' height='9' fill='${color}'/%3E%3C/svg%3E`;
const IMG = image("%237c3aed");

interface ReleaseFile {
  readonly path: string;
  readonly content: Uint8Array;
  readonly type: string;
}

type JsonRecord = Record<string, unknown>;

const section = (id: string, type: string, props: JsonRecord): JsonRecord => ({ id, type, props });
const page = (id: string, route: string, sections: JsonRecord[]): JsonRecord => ({
  id,
  title: id,
  route,
  layoutId: "site",
  sections,
});

const PAGES: JsonRecord[] = [
  page("home", "/", []),
  page("dialog", "/dialog", [
    section("dialog", "SectionDialog", {
      triggerLabel: "Open booking",
      title: "Booking",
      closeLabel: "Close booking",
      sections: [section("dialog-text", "MarkdownPage", { content: "Dialog body text" })],
    }),
  ]),
  page("album", "/album", [
    section("album", "AlbumGrid", {
      heading: "Albums",
      previewLabel: "Preview cover",
      items: [{ id: "album-1", name: "First album", cover: IMG }],
    }),
  ]),
  page("menu-display", "/menu-display", [
    section("menu-display", "MenuDisplay", {
      pages: [{ front: IMG }],
      fullscreenLabel: "Fullscreen",
    }),
  ]),
  // Enough content to scroll, with a dialog trigger at the bottom of the page.
  page("long", "/long", [
    section("filler", "MarkdownPage", {
      content: Array.from({ length: 60 }, (_, n) => `Paragraph ${n}.`).join("\n\n"),
    }),
    section("dialog", "SectionDialog", {
      triggerLabel: "Open booking",
      title: "Booking",
      closeLabel: "Close booking",
      sections: [section("dialog-text", "MarkdownPage", { content: "Dialog body text" })],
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
  document.site.nav = [{ label: "Home", href: "/" }];
  document.site.menuLinks = [{ label: "Dialog", href: "/dialog" }];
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
  });
  if (!result.ok || !result.files) throw new Error(JSON.stringify(result.problems));
  return result.files;
}

function serve(files: readonly ReleaseFile[]): Promise<{ server: Server; origin: string }> {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const server = createServer((request, response) => {
    let path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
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

interface ModalCase {
  readonly name: string;
  readonly path: string;
  /** Finds the control that opens the dialog (a button, by CSS selector or by its text inside a scope). */
  readonly trigger: { readonly selector: string; readonly text?: string };
  readonly closeSelector: string;
  /** Whether the dialog leaves a visible backdrop at this viewport, so a click outside it closes it. */
  readonly backdrop: boolean;
  readonly viewport?: { readonly width: number; readonly height: number };
}

const MOBILE = { width: 390, height: 844 } as const;

const CASES: readonly ModalCase[] = [
  {
    name: "menu sheet",
    path: "/",
    trigger: { selector: ".site-menu-button" },
    closeSelector: "dialog .site-sheet-close",
    backdrop: true,
  },
  {
    name: "SectionDialog",
    path: "/dialog",
    trigger: { selector: '[data-section-id="dialog"] button[aria-haspopup="dialog"]' },
    closeSelector: 'dialog button[aria-label="Close booking"]',
    // The panel is `min(34rem, 100%)` wide: at 390 px it fills the viewport and leaves no backdrop.
    backdrop: false,
  },
  {
    name: "SectionDialog on a wide viewport",
    path: "/dialog",
    trigger: { selector: '[data-section-id="dialog"] button[aria-haspopup="dialog"]' },
    closeSelector: 'dialog button[aria-label="Close booking"]',
    backdrop: true,
    viewport: { width: 1280, height: 800 },
  },
  {
    name: "AlbumGrid preview",
    path: "/album",
    trigger: { selector: '[data-section-id="album"] button', text: "Preview cover" },
    closeSelector: 'dialog button[aria-label="Close"]',
    backdrop: true,
  },
  {
    name: "MenuDisplay fullscreen",
    path: "/menu-display",
    trigger: { selector: '[data-section-id="menu-display"] button', text: "Fullscreen" },
    closeSelector: 'dialog button[aria-label="Close"]',
    // The viewer is the whole viewport: nothing is left to click outside it.
    backdrop: false,
  },
];

describe("native modals in a real browser", () => {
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
    viewport: { width: number; height: number },
    path: string,
    run: (page: Page) => Promise<void>,
  ): Promise<void> {
    const tab = await browser.newPage();
    const failures: string[] = [];
    tab.on("response", (response) => {
      if (response.status() === 404) failures.push(`404 ${response.url()}`);
    });
    tab.on("pageerror", (error) => failures.push(`pageerror ${String(error)}`));
    tab.on("console", (message) => {
      const text = message.text();
      if (message.type() === "error" && (text.includes("CMS_HYDRATION_MISMATCH") || text.includes("CMS_UNCAUGHT"))) {
        failures.push(`console.error ${text}`);
      }
    });
    try {
      await tab.setViewport(viewport);
      await tab.goto(`${origin}${path}`, { waitUntil: "networkidle0" });
      // Hydration finishes just after load; give the runtime a beat before sending input.
      await sleep(250);
      await run(tab);
      expect(failures).toEqual([]);
    } finally {
      await tab.close();
    }
  }

  async function triggerOf(tab: Page, spec: ModalCase["trigger"]): Promise<ElementHandle<Element>> {
    const handle = await tab.evaluateHandle(
      (selector, text) =>
        [...document.querySelectorAll(selector)].find((node) => !text || (node.textContent ?? "").trim() === text) ??
        null,
      spec.selector,
      spec.text,
    );
    const element = handle.asElement();
    if (!element) throw new Error(`No trigger for ${spec.selector}`);
    return element as ElementHandle<Element>;
  }

  const modalOpen = (tab: Page): Promise<boolean> =>
    tab.evaluate(() => {
      const dialog = document.querySelector("dialog");
      // With the motion preset on, the dialog is in place only once its entry transition has finished.
      return (
        dialog !== null &&
        dialog.hasAttribute("open") &&
        dialog.matches(":modal") &&
        dialog.getAnimations().every((animation) => animation.playState === "finished")
      );
    });

  const dialogCount = (tab: Page): Promise<number> => tab.evaluate(() => document.querySelectorAll("dialog").length);

  const focusOnTrigger = (tab: Page, trigger: ElementHandle<Element>): Promise<boolean> =>
    tab.evaluate((node) => document.activeElement === node, trigger);

  for (const modal of CASES) {
    describe(modal.name, () => {
      const viewport = modal.viewport ?? MOBILE;

      it(`is absent and covers nothing while closed (${viewport.width}x${viewport.height})`, async () => {
        await withPage(viewport, modal.path, async (tab) => {
          expect(await dialogCount(tab)).toBe(0);
          // Whatever sits at the right edge and at the centre is page content, never a dialog.
          const covered = await tab.evaluate(
            (width, height) => {
              const points: [number, number][] = [
                [width - 20, height / 2],
                [width / 2, height / 2],
              ];
              return points.some(([x, y]) => document.elementFromPoint(x, y)?.closest("dialog") != null);
            },
            viewport.width,
            viewport.height,
          );
          expect(covered).toBe(false);
        });
      }, 60_000);

      it("opens as a modal, locks scroll, keeps Tab inside, and Escape returns focus to the trigger", async () => {
        await withPage(viewport, modal.path, async (tab) => {
          const trigger = await triggerOf(tab, modal.trigger);
          await trigger.click();
          await poll("modal open", () => modalOpen(tab));
          expect(
            await tab.evaluate(() => ({
              html: document.documentElement.style.overflow,
              body: document.body.style.overflow,
            })),
          ).toEqual({ html: "hidden", body: "hidden" });
          // Focus moved into the dialog.
          expect(await tab.evaluate(() => document.activeElement?.closest("dialog") !== null)).toBe(true);

          // Tab from the last focusable element, and further, never reaches the page behind the modal.
          const stops = await tab.evaluate(() => document.querySelectorAll("dialog a[href], dialog button").length);
          for (let press = 0; press < stops + 2; press += 1) {
            await tab.keyboard.press("Tab");
            const where = await tab.evaluate(() => {
              const active = document.activeElement;
              if (!active || active === document.body || active === document.documentElement) return "document";
              return active.closest("dialog") ? "dialog" : `page:${active.tagName}.${active.className}`;
            });
            expect(["dialog", "document"]).toContain(where);
          }

          await tab.keyboard.press("Escape");
          await poll("dialog gone", async () => (await dialogCount(tab)) === 0);
          expect(await focusOnTrigger(tab, trigger)).toBe(true);
          expect(
            await tab.evaluate(() => ({
              html: document.documentElement.style.overflow,
              body: document.body.style.overflow,
            })),
          ).toEqual({ html: "", body: "" });
        });
      }, 60_000);

      it("closes by its close button and returns focus to the trigger", async () => {
        await withPage(viewport, modal.path, async (tab) => {
          const trigger = await triggerOf(tab, modal.trigger);
          await trigger.click();
          await poll("modal open", () => modalOpen(tab));
          await tab.click(modal.closeSelector);
          await poll("dialog gone", async () => (await dialogCount(tab)) === 0);
          expect(await focusOnTrigger(tab, trigger)).toBe(true);
        });
      }, 60_000);

      it(
        modal.backdrop ? "closes on a backdrop click" : "leaves no backdrop to click: it covers the viewport",
        async () => {
          await withPage(viewport, modal.path, async (tab) => {
            const trigger = await triggerOf(tab, modal.trigger);
            await trigger.click();
            await poll("modal open", () => modalOpen(tab));
            const rect = await tab.evaluate(() => {
              const box = document.querySelector("dialog")!.getBoundingClientRect();
              return { left: box.left, top: box.top, width: box.width, height: box.height };
            });
            if (!modal.backdrop) {
              expect(rect.width).toBeGreaterThanOrEqual(viewport.width);
              expect(rect.height).toBeGreaterThanOrEqual(viewport.height);
              return;
            }
            // A point in the strip the dialog leaves on its left.
            expect(rect.left).toBeGreaterThan(10);
            await tab.mouse.click(5, viewport.height / 2);
            await poll("dialog gone", async () => (await dialogCount(tab)) === 0);
            expect(await focusOnTrigger(tab, trigger)).toBe(true);
          });
        },
        60_000,
      );
    });
  }

  it("a page that scrolls is restored to its scroll position after a modal closes", async () => {
    await withPage(MOBILE, "/long", async (tab) => {
      const trigger = await triggerOf(tab, { selector: '[data-section-id="dialog"] button[aria-haspopup="dialog"]' });
      await trigger.evaluate((node) => node.scrollIntoView({ block: "center" }));
      const before = await tab.evaluate(() => window.scrollY);
      expect(before).toBeGreaterThan(0);
      await trigger.click();
      await poll("modal open", () => modalOpen(tab));
      await tab.mouse.wheel({ deltaY: 400 });
      await sleep(100);
      expect(await tab.evaluate(() => window.scrollY)).toBe(before);
      await tab.keyboard.press("Escape");
      await poll("dialog gone", async () => (await dialogCount(tab)) === 0);
      expect(await tab.evaluate(() => window.scrollY)).toBe(before);
    });
  }, 60_000);
});
