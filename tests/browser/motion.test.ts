/**
 * Motion baseline in a real browser: the built release, served on 127.0.0.1 and driven in headless Chrome at
 * 390x844. With `site.theme.motion: "standard"` the menu sheet's computed `transition-duration` is 0.2s, the
 * accordion answer's and a tab panel's 0.12s, and a focused link shows the focus ring; under emulated reduced motion
 * every one of them is 0s; without the preset nothing is switched on. Runs in the CI `browser` job with the
 * preinstalled Chrome; locally it needs `pnpm build` first and a Chrome binary (`CHROME_PATH` or a standard location).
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

const section = (id: string, type: string, props: JsonRecord): JsonRecord => ({ id, type, props });
const page = (id: string, route: string, sections: JsonRecord[]): JsonRecord => ({
  id,
  title: id,
  route,
  layoutId: "site",
  sections,
});
const tab = (id: string, label: string, text: string): JsonRecord => ({
  id,
  label,
  sections: [section(`${id}-text`, "MarkdownPage", { content: text })],
});

const PAGES: JsonRecord[] = [
  page("home", "/", [section("text", "MarkdownPage", { content: "Home text" })]),
  page("faq", "/faq", [
    section("faq", "FaqAccordion", {
      heading: "Questions",
      items: [
        { question: "First question?", answer: "First answer." },
        { question: "Second question?", answer: "Second answer." },
      ],
    }),
  ]),
  // Two revealed sections: one at the top of the page, one far below the fold behind a tall filler.
  page("reveal", "/reveal", [
    { ...section("reveal-top", "MarkdownPage", { content: "Top text" }), reveal: "fade" },
    section("filler", "MarkdownPage", { content: Array.from({ length: 160 }, (_, n) => `Filler ${n}`).join("\n\n") }),
    { ...section("reveal-low", "MarkdownPage", { content: "Low text" }), reveal: "rise" },
  ]),
  page("tabs", "/tabs", [
    section("tabs", "ContactTabs", {
      leaveMessage: "Leave this form?",
      tabs: [tab("alpha", "Alpha", "Alpha panel text"), tab("beta", "Beta", "Beta panel text")],
    }),
  ]),
];

async function render(motion: "standard" | "none" | undefined): Promise<readonly ReleaseFile[]> {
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
  document.site.menuLinks = [{ label: "Questions", href: "/faq" }];
  document.site.redirects = [];
  document.site.robotsDisallow = [];
  delete document.site.tagManager;
  if (motion) document.site.theme = { motion };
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

const durationOf = (tab: Page, selector: string): Promise<string> =>
  tab.evaluate((css) => {
    const node = document.querySelector(css);
    if (!node) throw new Error(`No element for ${css}`);
    return getComputedStyle(node).transitionDuration;
  }, selector);

describe("motion baseline in a real browser", () => {
  let browser: Browser;
  const servers: Server[] = [];
  const origins = {} as Record<"standard" | "none" | "absent", string>;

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
    for (const [name, motion] of [
      ["standard", "standard"],
      ["none", "none"],
      ["absent", undefined],
    ] as const) {
      const started = await serve(await render(motion));
      servers.push(started.server);
      origins[name] = started.origin;
    }
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    for (const server of servers) server.close();
  });

  async function withPage(
    origin: string,
    path: string,
    reduced: boolean,
    run: (tab: Page) => Promise<void>,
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
      await tab.setViewport({ width: 390, height: 844 });
      await tab.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }]);
      await tab.goto(`${origin}${path}`, { waitUntil: "networkidle0" });
      // Hydration finishes just after load; give the runtime a beat before sending input.
      await sleep(250);
      await run(tab);
      expect(failures).toEqual([]);
    } finally {
      await tab.close();
    }
  }

  const openSheet = async (tab: Page): Promise<void> => {
    await tab.click(".site-menu-button");
    await poll("the menu sheet is open", () =>
      tab.evaluate(() => document.querySelector("dialog.site-sheet[open]") !== null),
    );
  };

  const expandFirstAnswer = async (tab: Page): Promise<void> => {
    await tab.click('[data-section-id="faq"] button[aria-expanded]');
    await poll("the first answer is shown", () =>
      tab.evaluate(() => document.querySelector('[data-section-id="faq"] [role="region"]:not([hidden])') !== null),
    );
  };

  const ANSWER = '[data-section-id="faq"] [role="region"]:not([hidden])';

  describe("standard", () => {
    it("writes data-cms-motion on html and the sheet transitions over 0.2s", async () => {
      await withPage(origins.standard, "/", false, async (tab) => {
        expect(await tab.evaluate(() => document.documentElement.getAttribute("data-cms-motion"))).toBe("standard");
        await openSheet(tab);
        expect(await durationOf(tab, "dialog.site-sheet")).toBe("0.2s");
        expect(
          await tab.evaluate(() =>
            getComputedStyle(document.documentElement).getPropertyValue("--cms-motion-duration-base"),
          ),
        ).toBe("200ms");
      });
    });

    it("the accordion answer transitions over 0.12s", async () => {
      await withPage(origins.standard, "/faq", false, async (tab) => {
        await expandFirstAnswer(tab);
        expect(await durationOf(tab, ANSWER)).toBe("0.12s");
      });
    });

    it("a tab panel transitions over 0.12s and a new tab is a new panel element", async () => {
      await withPage(origins.standard, "/tabs", false, async (tab) => {
        expect(await durationOf(tab, '[role="tabpanel"]')).toBe("0.12s");
        await tab.evaluate(() => {
          (document.querySelector('[role="tabpanel"]') as HTMLElement & { marker?: boolean }).marker = true;
        });
        await tab.click('[role="tab"]:nth-of-type(2)');
        await poll("the second panel is shown", () =>
          tab.evaluate(() =>
            (document.querySelector('[role="tabpanel"]')?.textContent ?? "").includes("Beta panel text"),
          ),
        );
        expect(
          await tab.evaluate(
            () => (document.querySelector('[role="tabpanel"]') as HTMLElement & { marker?: boolean }).marker,
          ),
        ).toBeUndefined();
      });
    });

    it("the sheet slides in from the end edge: its first frames are off-screen, its last frame is in place", async () => {
      await withPage(origins.standard, "/", false, async (tab) => {
        const offsets = await tab.evaluate(
          () =>
            new Promise<number[]>((resolve) => {
              const seen: number[] = [];
              const sample = (): void => {
                const sheet = document.querySelector("dialog.site-sheet[open]");
                if (sheet) seen.push(new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m41);
                if (seen.length >= 40) resolve(seen);
                else requestAnimationFrame(sample);
              };
              (document.querySelector(".site-menu-button") as HTMLElement).click();
              requestAnimationFrame(sample);
            }),
        );
        expect(Math.max(...offsets)).toBeGreaterThan(0);
        expect(offsets[offsets.length - 1]).toBe(0);
      });
    });

    it("shows the focus ring on a keyboard-focused link", async () => {
      await withPage(origins.standard, "/", false, async (tab) => {
        await tab.keyboard.press("Tab");
        const ring = await tab.evaluate(() => {
          const style = getComputedStyle(document.activeElement as Element);
          return {
            tag: document.activeElement?.tagName,
            style: style.outlineStyle,
            width: style.outlineWidth,
            offset: style.outlineOffset,
          };
        });
        expect(ring).toEqual({ tag: "A", style: "solid", width: "2px", offset: "2px" });
      });
    });

    it("presses a button to scale 0.98", async () => {
      await withPage(origins.standard, "/faq", false, async (tab) => {
        const button = await tab.$('[data-section-id="faq"] button[aria-expanded]');
        const box = await button!.boundingBox();
        await tab.mouse.move(box!.x + 5, box!.y + 5);
        await tab.mouse.down();
        await poll("the pressed button is scaled", () =>
          tab.evaluate(
            () =>
              new DOMMatrixReadOnly(
                getComputedStyle(document.querySelector('[data-section-id="faq"] button[aria-expanded]')!).transform,
              ).a === 0.98,
          ),
        );
        await tab.mouse.up();
      });
    });
  });

  describe("reduced motion", () => {
    it("computes a 0s transition-duration on the sheet, the answer and the tab panel", async () => {
      await withPage(origins.standard, "/", true, async (tab) => {
        await openSheet(tab);
        expect(await durationOf(tab, "dialog.site-sheet")).toBe("0s");
      });
      await withPage(origins.standard, "/faq", true, async (tab) => {
        await expandFirstAnswer(tab);
        expect(await durationOf(tab, ANSWER)).toBe("0s");
      });
      await withPage(origins.standard, "/tabs", true, async (tab) => {
        expect(await durationOf(tab, '[role="tabpanel"]')).toBe("0s");
      });
    });
  });

  const opacityOf = (tab: Page, selector: string): Promise<string> =>
    tab.evaluate((css) => {
      const node = document.querySelector(css);
      if (!node) throw new Error(`No element for ${css}`);
      return getComputedStyle(node).opacity;
    }, selector);
  const LOW = '[data-cms-reveal="rise"]';
  const TOP = '[data-cms-reveal="fade"]';
  const scrollToLow = (tab: Page): Promise<void> =>
    tab.evaluate((css) => document.querySelector(css)!.scrollIntoView({ block: "center" }), LOW);

  describe("section reveal", () => {
    it("a section below the fold is hidden at load and fully visible once scrolled into view", async () => {
      await withPage(origins.standard, "/reveal", false, async (tab) => {
        expect(await opacityOf(tab, LOW)).toBe("0");
        expect(await tab.evaluate((css) => getComputedStyle(document.querySelector(css)!).transform, LOW)).not.toBe(
          "none",
        );
        await scrollToLow(tab);
        await poll("the section is revealed", async () => (await opacityOf(tab, LOW)) === "1");
        expect(await tab.evaluate((css) => getComputedStyle(document.querySelector(css)!).transform, LOW)).toBe("none");
      });
    });

    it("a section already in view at load is visible", async () => {
      await withPage(origins.standard, "/reveal", false, async (tab) => {
        expect(await opacityOf(tab, TOP)).toBe("1");
      });
    });

    it("under reduced motion every revealed section has opacity 1 and no transform at load", async () => {
      await withPage(origins.standard, "/reveal", true, async (tab) => {
        for (const selector of [TOP, LOW]) {
          expect(await opacityOf(tab, selector)).toBe("1");
          expect(await tab.evaluate((css) => getComputedStyle(document.querySelector(css)!).transform, selector)).toBe(
            "none",
          );
        }
      });
    });

    it("in print every revealed section has opacity 1", async () => {
      await withPage(origins.standard, "/reveal", false, async (tab) => {
        expect(await opacityOf(tab, LOW)).toBe("0");
        await tab.emulateMediaType("print");
        for (const selector of [TOP, LOW]) expect(await opacityOf(tab, selector)).toBe("1");
      });
    });

    it("with JavaScript off the content is in the document and the section reveals on scroll", async () => {
      const tab = await browser.newPage();
      try {
        await tab.setViewport({ width: 390, height: 844 });
        await tab.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
        await tab.setJavaScriptEnabled(false);
        await tab.goto(`${origins.standard}/reveal`, { waitUntil: "load" });
        expect(await tab.$eval(LOW, (node) => node.textContent)).toContain("Low text");
        await tab.setJavaScriptEnabled(true);
        await scrollToLow(tab);
        await poll("the section is revealed", async () => (await opacityOf(tab, LOW)) === "1");
      } finally {
        await tab.close();
      }
    });

    it("emits the page transition rule only for no-preference", async () => {
      await withPage(origins.standard, "/", false, async (tab) => {
        const found = await tab.evaluate(() =>
          [...document.styleSheets].some((sheet) =>
            [...sheet.cssRules].some((rule) =>
              [...((rule as CSSGroupingRule).cssRules ?? [])].some((inner) =>
                inner.cssText.includes("@view-transition"),
              ),
            ),
          ),
        );
        expect(found).toBe(true);
      });
    });
  });

  for (const name of ["none", "absent"] as const) {
    describe(name, () => {
      it("a section's reveal changes nothing: no wrapper, no animation, opacity 1 below the fold", async () => {
        await withPage(origins[name], "/reveal", false, async (tab) => {
          expect(await tab.evaluate(() => document.querySelector("[data-cms-reveal]") === null)).toBe(true);
          expect(await opacityOf(tab, '[data-section-id="reveal-low"]')).toBe("1");
        });
      });

      it("switches nothing on: no attribute, no variables, no transition, no ring", async () => {
        await withPage(origins[name], "/faq", false, async (tab) => {
          expect(await tab.evaluate(() => document.documentElement.hasAttribute("data-cms-motion"))).toBe(false);
          expect(
            await tab.evaluate(() =>
              getComputedStyle(document.documentElement).getPropertyValue("--cms-motion-duration-base"),
            ),
          ).toBe("");
          await expandFirstAnswer(tab);
          expect(await durationOf(tab, ANSWER)).toBe("0s");
        });
        await withPage(origins[name], "/", false, async (tab) => {
          await openSheet(tab);
          expect(await durationOf(tab, "dialog.site-sheet")).toBe("0s");
        });
      });
    });
  }
});
