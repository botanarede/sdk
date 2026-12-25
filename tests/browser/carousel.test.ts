/**
 * Hero carousel motion in a real browser: the built release is served on 127.0.0.1 and driven in headless Chrome at
 * 390x844. The pause button stops autoplay and play resumes it; hover and focus hold it; reduced motion means no
 * autoplay, no button and an instant change; `slide` and `fade` change the slides through a view transition where
 * Chrome has one and through a CSS transition where it does not (the API is removed before any script runs); the
 * arrows, dots and keys still work. Runs in the CI `browser` job; locally it needs `pnpm build` first and a Chrome
 * binary (`CHROME_PATH` or a standard location). `SDK_TEST_MOTION=standard` repeats the cases with the preset on.
 */
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import puppeteer, { type Browser, type Page } from "puppeteer-core";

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

const image = (color: string): string =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9'%3E` +
  `%3Crect width='16' height='9' fill='${color}'/%3E%3C/svg%3E`;
const SLIDES = [
  { desktopImage: image("%237c3aed"), alt: "Slide one" },
  { desktopImage: image("%23059669"), alt: "Slide two" },
  { desktopImage: image("%23dc2626"), alt: "Slide three" },
];

const hero = (props: JsonRecord): JsonRecord => ({
  id: "hero",
  type: "HeroCarousel",
  props: { slides: SLIDES, height: "30vh", dots: true, arrows: true, ...props },
});
const page = (id: string, route: string, props: JsonRecord): JsonRecord => ({
  id,
  title: id,
  route,
  layoutId: "site",
  sections: [hero(props)],
});

const AUTO = { autoplay: true, interval: 300 };
const MANUAL = { autoplay: false };
const PAGES: JsonRecord[] = [
  page("home", "/", { ...AUTO }),
  page("fade", "/fade", { ...AUTO, transition: "fade" }),
  page("slide", "/slide", { ...AUTO, transition: "slide" }),
  page("none", "/none", { ...AUTO, transition: "none" }),
  page("manual-slide", "/manual-slide", { ...MANUAL, transition: "slide" }),
  page("manual-fade", "/manual-fade", { ...MANUAL, transition: "fade" }),
  page("manual-none", "/manual-none", { ...MANUAL, transition: "none" }),
  page("manual", "/manual", { ...MANUAL }),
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
  document.site.menuLinks = [];
  document.site.redirects = [];
  document.site.robotsDisallow = [];
  delete document.site.tagManager;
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
    await sleep(40);
  }
}

const HERO = '[data-section-id="hero"]';
const PAUSE = `${HERO} > button[aria-pressed]`;
const SLIDE = `${HERO} [aria-roledescription="slide"]:not([aria-hidden="true"])`;
const NEXT = `${HERO} button[aria-label="Next slide"]`;

const label = (tab: Page): Promise<string | null> => tab.$eval(SLIDE, (node) => node.getAttribute("aria-label"));
const waitForLabel = (tab: Page, expected: string): Promise<void> =>
  poll(`slide label ${expected}`, async () => (await label(tab)) === expected);

describe("hero carousel motion in a real browser", () => {
  let browser: Browser;
  let server: Server;
  let origin = "";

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
    const started = await serve(await render());
    server = started.server;
    origin = started.origin;
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    server?.close();
  });

  async function withPage(
    path: string,
    options: { reduced?: boolean; noViewTransition?: boolean },
    run: (tab: Page) => Promise<void>,
  ): Promise<void> {
    const tab = await browser.newPage();
    const failures: string[] = [];
    tab.on("pageerror", (error) => failures.push(`pageerror ${String(error)}`));
    tab.on("console", (message) => {
      const text = message.text();
      if (message.type() === "error" && (text.includes("CMS_HYDRATION_MISMATCH") || text.includes("CMS_UNCAUGHT"))) {
        failures.push(`console.error ${text}`);
      }
    });
    try {
      await tab.setViewport({ width: 390, height: 844 });
      await tab.emulateMediaFeatures([
        { name: "prefers-reduced-motion", value: options.reduced ? "reduce" : "no-preference" },
      ]);
      await tab.evaluateOnNewDocument((remove: boolean) => {
        const w = window as unknown as { __viewTransitions: number };
        w.__viewTransitions = 0;
        const original = Document.prototype.startViewTransition;
        if (remove || !original) {
          Object.defineProperty(Document.prototype, "startViewTransition", { value: undefined, configurable: true });
          return;
        }
        Document.prototype.startViewTransition = function (this: Document, ...args: Parameters<typeof original>) {
          w.__viewTransitions += 1;
          return original.apply(this, args);
        } as typeof original;
      }, Boolean(options.noViewTransition));
      await tab.goto(`${origin}${path}`, { waitUntil: "networkidle0" });
      await tab.waitForSelector(HERO);
      // Park the pointer outside the carousel (30vh of 844px), then give hydration a beat.
      await tab.mouse.move(5, 830);
      await sleep(200);
      await run(tab);
      expect(failures).toEqual([]);
    } finally {
      await tab.close();
    }
  }

  const trackTransform = (tab: Page): Promise<number> =>
    tab.evaluate((selector) => {
      const track = document.querySelector(selector)!.parentElement as HTMLElement;
      return new DOMMatrixReadOnly(getComputedStyle(track).transform).m41;
    }, SLIDE);
  /** The adapter releases its view transition names when the transition ends. */
  const settled = (tab: Page): Promise<void> =>
    poll("the view transition to end", () =>
      tab.evaluate(() => document.documentElement.style.getPropertyValue("view-transition-name") === ""),
    );
  const viewTransitions = (tab: Page): Promise<number> =>
    tab.evaluate(() => (window as unknown as { __viewTransitions: number }).__viewTransitions);

  describe("pause, play, hover and focus", () => {
    it("the pause button appears after hydration, is first in focus order and reachable by keyboard", async () => {
      await withPage("/", {}, async (tab) => {
        await poll("the pause button", async () => (await tab.$(PAUSE)) !== null);
        expect(await tab.$eval(PAUSE, (node) => node.getAttribute("aria-label"))).toBe("Pause slides");
        expect(await tab.$eval(PAUSE, (node) => node.getAttribute("aria-pressed"))).toBe("false");
        expect(await tab.$eval(HERO, (node) => node.firstElementChild?.matches("button[aria-pressed]"))).toBe(true);
        await tab.focus(HERO);
        await tab.keyboard.press("Tab");
        expect(await tab.evaluate(() => document.activeElement?.getAttribute("aria-label"))).toBe("Pause slides");
        await tab.keyboard.press("Enter");
        expect(await tab.$eval(PAUSE, (node) => node.getAttribute("aria-label"))).toBe("Play slides");
        expect(await tab.$eval(PAUSE, (node) => node.getAttribute("aria-pressed"))).toBe("true");
      });
    });

    it("pause stops the slide change for several intervals and play resumes it", async () => {
      await withPage("/", {}, async (tab) => {
        await poll("the pause button", async () => (await tab.$(PAUSE)) !== null);
        await tab.click(PAUSE);
        const held = await label(tab);
        await sleep(1_000);
        expect(await label(tab)).toBe(held);
        await tab.click(PAUSE);
        expect(await tab.$eval(PAUSE, (node) => node.getAttribute("aria-label"))).toBe("Pause slides");
        await poll("autoplay resumed", async () => (await label(tab)) !== held);
      });
    });

    it("the pointer over the carousel holds autoplay, and leaving lets it go on", async () => {
      await withPage("/", {}, async (tab) => {
        await poll("the pause button", async () => (await tab.$(PAUSE)) !== null);
        await tab.mouse.move(200, 150);
        const held = await label(tab);
        await sleep(1_000);
        expect(await label(tab)).toBe(held);
        // Holding is not pausing: the button still offers pause.
        expect(await tab.$eval(PAUSE, (node) => node.getAttribute("aria-pressed"))).toBe("false");
        await tab.mouse.move(5, 830);
        await poll("autoplay went on", async () => (await label(tab)) !== held);
      });
    });

    it("focus inside the carousel holds autoplay, and leaving lets it go on", async () => {
      await withPage("/", {}, async (tab) => {
        await poll("the pause button", async () => (await tab.$(PAUSE)) !== null);
        await tab.focus(HERO);
        const held = await label(tab);
        await sleep(1_000);
        expect(await label(tab)).toBe(held);
        await tab.evaluate(() => (document.activeElement as HTMLElement).blur());
        await poll("autoplay went on", async () => (await label(tab)) !== held);
      });
    });
  });

  describe("reduced motion", () => {
    it("has no autoplay and no pause button, and the change is instant", async () => {
      await withPage("/slide", { reduced: true }, async (tab) => {
        await poll(
          "reduced motion seen",
          async () => (await tab.$eval(HERO, (node) => node.getAttribute("data-reduced-motion"))) === "true",
        );
        await sleep(1_000);
        expect(await label(tab)).toBe("Slide 1 of 3");
        expect(await tab.$(PAUSE)).toBeNull();
        await tab.click(NEXT);
        await waitForLabel(tab, "Slide 2 of 3");
        expect(
          await tab.evaluate(
            (selector) => getComputedStyle(document.querySelector(selector)!.parentElement!).transitionDuration,
            SLIDE,
          ),
        ).toBe("0s");
        expect(await trackTransform(tab)).toBe(-390);
        expect(await viewTransitions(tab)).toBe(0);
      });
    });
  });

  describe("transition", () => {
    it("an absent transition and none do not use a view transition", async () => {
      await withPage("/manual", {}, async (tab) => {
        await tab.click(NEXT);
        await waitForLabel(tab, "Slide 2 of 3");
        expect(await viewTransitions(tab)).toBe(0);
      });
      await withPage("/manual-none", {}, async (tab) => {
        await tab.click(NEXT);
        await waitForLabel(tab, "Slide 2 of 3");
        expect(await viewTransitions(tab)).toBe(0);
        expect(await tab.$eval(SLIDE, (node) => getComputedStyle(node).transitionDuration)).toBe("0s");
      });
    });

    it("slide moves the track through a view transition, and arrows, dots and keys still work", async () => {
      await withPage("/manual-slide", {}, async (tab) => {
        expect(await trackTransform(tab)).toBe(0);
        await tab.click(NEXT);
        await waitForLabel(tab, "Slide 2 of 3");
        expect(await viewTransitions(tab)).toBe(1);
        await poll("the track moved", async () => (await trackTransform(tab)) === -390);
        // The browser holds the page still while a view transition runs; the next input waits for it to end.
        await settled(tab);
        await tab.click(`${HERO} button[aria-label="Go to slide 3"]`);
        await waitForLabel(tab, "Slide 3 of 3");
        await poll("the track at the end", async () => (await trackTransform(tab)) === -780);
        await settled(tab);
        await tab.click(`${HERO} button[aria-label="Previous slide"]`);
        await waitForLabel(tab, "Slide 2 of 3");
        await settled(tab);
        await tab.focus(HERO);
        await tab.keyboard.press("ArrowLeft");
        await waitForLabel(tab, "Slide 1 of 3");
        await poll("the track back", async () => (await trackTransform(tab)) === 0);
        expect(await viewTransitions(tab)).toBe(4);
      });
    });

    it("slide animates the old and new image of the view transition", async () => {
      await withPage("/manual-slide", {}, async (tab) => {
        await tab.evaluate(() => {
          const w = window as unknown as { __seen: Set<string> };
          w.__seen = new Set();
          const watch = (): void => {
            for (const animation of document.getAnimations()) {
              const effect = animation.effect as KeyframeEffect | null;
              if (effect?.pseudoElement?.includes("cms-slides")) w.__seen.add(effect.pseudoElement);
            }
            requestAnimationFrame(watch);
          };
          requestAnimationFrame(watch);
        });
        await tab.click(NEXT);
        await waitForLabel(tab, "Slide 2 of 3");
        await poll("pseudo-element animations", async () =>
          tab.evaluate(() => (window as unknown as { __seen: Set<string> }).__seen.size >= 3),
        );
      });
    });

    it("slide uses the CSS transition where there is no view transition API", async () => {
      await withPage("/manual-slide", { noViewTransition: true }, async (tab) => {
        const seen = await tab.evaluate(
          (selector) =>
            new Promise<number[]>((resolve) => {
              const track = document.querySelector(selector)!.parentElement as HTMLElement;
              const values: number[] = [];
              const sample = (): void => {
                values.push(new DOMMatrixReadOnly(getComputedStyle(track).transform).m41);
                if (values.length >= 90) resolve(values);
                else requestAnimationFrame(sample);
              };
              (document.querySelector('[aria-label="Next slide"]') as HTMLElement).click();
              requestAnimationFrame(sample);
            }),
          SLIDE,
        );
        expect(seen.some((value) => value < 0 && value > -390)).toBe(true);
        expect(seen[seen.length - 1]).toBe(-390);
        expect(await viewTransitions(tab)).toBe(0);
      });
    });

    it("fade changes the current slide through a view transition, and by CSS opacity without one", async () => {
      await withPage("/manual-fade", {}, async (tab) => {
        await tab.click(NEXT);
        await waitForLabel(tab, "Slide 2 of 3");
        expect(await viewTransitions(tab)).toBe(1);
      });
      await withPage("/manual-fade", { noViewTransition: true }, async (tab) => {
        const opacities = await tab.evaluate(
          () =>
            new Promise<number[]>((resolve) => {
              const second = document.querySelectorAll('[aria-roledescription="slide"]')[1] as HTMLElement;
              const values: number[] = [];
              const sample = (): void => {
                values.push(Number(getComputedStyle(second).opacity));
                if (values.length >= 90) resolve(values);
                else requestAnimationFrame(sample);
              };
              (document.querySelector('[aria-label="Next slide"]') as HTMLElement).click();
              requestAnimationFrame(sample);
            }),
        );
        expect(opacities.some((value) => value > 0 && value < 1)).toBe(true);
        expect(opacities[opacities.length - 1]).toBe(1);
      });
    });

    it("autoplay with slide keeps advancing through the view transition", async () => {
      await withPage("/slide", {}, async (tab) => {
        await poll("two changes", async () => (await viewTransitions(tab)) >= 2, 8_000);
        await poll("the track moved", async () => (await trackTransform(tab)) !== 0);
      });
    });
  });
});
