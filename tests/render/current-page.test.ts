// @vitest-environment jsdom
/**
 * Current page in the menu: the link whose `href` is the page's route has `aria-current="page"` in the
 * inline menu and in the sheet, no other link has it, the optional `colors.navActive` colours it (a chrome surface's
 * own `navActive` wins), and a page with no matching link renders as before. Synthetic data only.
 */
import { act, createElement } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { SiteDocument } from "../../src/react/render/site-app.js";
import type { SitePayload } from "../../src/render/site-payload.js";
import { THEME_ASSETS, inputFor, themedDocument } from "./render-helpers.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
})) as never;

const pending = () => new Promise<never>(() => {});
const api = { getItems: pending, formDefinition: pending, availability: pending, submitForm: pending };

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

/** Tenant A with a home link in the menu (its pages are `/`, `/menu`, `/lunch`, `/contact`, `/members`). */
function inputWith(colors: Record<string, string> = {}, mutate?: (document: Record<string, any>) => void): RenderInput {
  const document = themedDocument();
  document.site.nav = [{ label: "Home", href: "/" }, ...document.site.nav];
  document.site.colors = { ...document.site.colors, ...colors };
  mutate?.(document);
  return inputFor("tenant-a", { document, assets: THEME_ASSETS });
}

function filesOf(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new Map(result.files.map((file) => [file.path, text(file.content)]));
}

const themeOf = (files: ReadonlyMap<string, string>) => files.get("/_cms/theme.css")!;

/** The labels of the links that carry `aria-current` in a rendered page. */
const currentLabels = (html: string) =>
  [...new DOMParser().parseFromString(html, "text/html").querySelectorAll('a[aria-current="page"]')].map(
    (link) => link.textContent,
  );

describe("inline menu", () => {
  it("on / only the home link has aria-current=page", () => {
    const html = filesOf(inputWith()).get("/index.html")!;
    expect(currentLabels(html)).toEqual(["Home"]);
    expect(html.match(/<a [^>]*aria-current="page"/g)).toHaveLength(1);
  });

  it.each([
    ["/menu.html", "Menu"],
    ["/contact.html", "Contact"],
  ])("on %s only its own link has it", (path, label) => {
    expect(currentLabels(filesOf(inputWith()).get(path)!)).toEqual([label]);
  });

  it("a page that is no menu link's href (and the not-found page) has no marker and no marker rule", () => {
    const files = filesOf(inputWith());
    for (const path of ["/members.html", "/404.html"]) {
      expect(currentLabels(files.get(path)!)).toEqual([]);
      expect(files.get(path)).not.toContain("aria-current");
    }
    expect(themeOf(files)).not.toContain("--cms-color-nav-active");
  });
});

describe("the colour", () => {
  it("colors.navActive sets the variable and the current link rule uses it", () => {
    const files = filesOf(inputWith({ navActive: "#000000" }));
    const html = files.get("/index.html")!;
    expect(themeOf(files)).toContain("--cms-color-nav-active:#000000");
    expect(html).toContain(
      '.site-nav a[aria-current="page"],.site-sheet a[aria-current="page"]{font-weight:700;color:var(--cms-color-nav-active,inherit)}',
    );
  });

  it("without it the variable is absent and the current link is only bold, keeping its own colour", () => {
    const files = filesOf(inputWith());
    expect(themeOf(files)).not.toContain("--cms-color-nav-active:");
    expect(files.get("/index.html")!).toContain("{font-weight:700;color:var(--cms-color-nav-active,inherit)}");
  });

  it("the value cannot close the rule or the style tag", () => {
    const files = filesOf(inputWith({ navActive: "#000;}body{x:y<" }));
    expect(themeOf(files)).toContain("--cms-color-nav-active:#000body");
    expect(themeOf(files)).not.toContain("x:y<");
  });

  it("a header surface that sets navActive wins inside the header and its sheet", () => {
    const files = filesOf(
      inputWith({ navActive: "#000000" }, (document) => {
        document.site.theme.surfaces.dark.navActive = "#ffcc00";
        document.site.theme.header = { surface: "dark" };
      }),
    );
    expect(themeOf(files)).toContain("--cms-color-nav-active:#000000");
    expect(themeOf(files)).toMatch(/\[data-cms-surface="dark"\]\{[^}]*--cms-color-nav-active:#ffcc00[^}]*\}/);
  });

  it("the Content-Security-Policy inputs are unchanged by the token", () => {
    const plain = renderRelease(inputWith());
    const marked = renderRelease(inputWith({ navActive: "#000000" }));
    if (!plain.ok || !marked.ok) throw new Error("expected releases");
    expect(marked.manifest.headerSets).toEqual(plain.manifest.headerSets);
    expect(marked.manifest.inlineScriptHashes).toEqual(plain.manifest.inlineScriptHashes);
  });
});

describe("the sheet (after hydration)", () => {
  let root: Root | null = null;
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    vi.restoreAllMocks();
  });

  async function openSheet(path: string) {
    const html = filesOf(inputWith({ navActive: "#000000" })).get(path)!;
    const parsed = new DOMParser().parseFromString(html, "text/html");
    document.replaceChild(document.importNode(parsed.documentElement, true), document.documentElement);
    const payload = JSON.parse(document.getElementById("__cms_data")!.textContent!) as SitePayload;
    const errors: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((...args) => errors.push(args));
    await act(async () => {
      root = hydrateRoot(
        document,
        createElement(SiteDocument, { lang: document.documentElement.lang, payload, api: api as never }),
        {
          onRecoverableError: (error) => errors.push(error),
        },
      );
    });
    await act(async () => document.querySelector<HTMLButtonElement>(".site-menu-button")!.click());
    return errors;
  }

  const sheetCurrent = () =>
    [...document.querySelectorAll('.site-sheet a[aria-current="page"]')].map((link) => link.textContent);

  it("hydrates with no mismatch and marks only the current page's link", async () => {
    expect(await openSheet("/menu.html")).toEqual([]);
    expect(sheetCurrent()).toEqual(["Menu"]);
    expect(document.querySelectorAll('.site-nav a[aria-current="page"]')).toHaveLength(1);
  });

  it("marks every sheet link that points at the page (a shortcut to the same route too)", async () => {
    expect(await openSheet("/lunch.html")).toEqual([]);
    expect(sheetCurrent()).toEqual(["Lunch", "Book now"]);
  });
});
