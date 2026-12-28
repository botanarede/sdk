/**
 * Per-page background (`site.theme.pageBackgrounds`): every rendered page carries its page id, and the shared
 * `/_cms/theme.css` selects the page's override by that id. An entry changes only the theme file and the manifest,
 * never a page's HTML. Bad keys and missing assets are render problems. Synthetic data and image bytes only.
 */
import { describe, expect, it } from "vitest";
import { renderPage, renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { sha256Hex } from "../../src/render/hash.js";
import { SITE_CHROME_CURRENT_CSS } from "../../src/react/render/site-chrome.js";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";
import { BACKGROUND_IMAGE, THEME_ASSETS, assetFile, fixture, inputFor, themedDocument } from "./render-helpers.js";

const PAGE_IMAGE = assetFile("png", 9);
const OTHER_IMAGE = assetFile("jpg", 11);
const assets = [...THEME_ASSETS, PAGE_IMAGE, OTHER_IMAGE];
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function withBackgrounds(
  pageBackgrounds: Record<string, unknown> | undefined,
  base: () => Record<string, any> = themedDocument,
  overrides: Partial<RenderInput> = {},
): RenderInput {
  const document = base();
  document.site.theme = { ...document.site.theme };
  if (pageBackgrounds) document.site.theme.pageBackgrounds = pageBackgrounds;
  return inputFor("tenant-a", { document, assets, ...overrides });
}

function filesOf(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new Map(result.files.map((file) => [file.path, text(file.content)]));
}

const themeCss = (files: ReadonlyMap<string, string>) => files.get("/_cms/theme.css")!;

/** The one rule of a page id selector in the shared theme file. */
function pageRule(css: string, pageId: string): string {
  const selector = `body[data-cms-page="${pageId}"]`;
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`no rule for ${selector}`);
  return css.slice(start, css.indexOf("}", start) + 1);
}

function problemsOf(input: RenderInput) {
  const result = renderRelease(input);
  if (result.ok) throw new Error("expected a render problem");
  return result.problems;
}

describe("page with and without an override", () => {
  const input = withBackgrounds({ menu: { image: PAGE_IMAGE.path, size: "contain", repeat: "repeat-x" } });
  const files = filesOf(input);
  const baseline = filesOf(withBackgrounds(undefined));

  it("emits the page's own background in the shared theme file, with colors.bg as the fallback", () => {
    expect(pageRule(themeCss(files), "menu")).toBe(
      `body[data-cms-page="menu"]{margin:0;font-family:var(--cms-font-body, system-ui,sans-serif);background:var(--cms-color-bg);background-color:var(--cms-color-bg);color:var(--cms-color-text);background-image:url("${PAGE_IMAGE.path}");background-size:contain;background-repeat:repeat-x}`,
    );
    expect(files.get("/menu.html")).toContain('<body data-cms-page="menu">');
  });

  it("the entry replaces the site background: no property of it leaks into the page", () => {
    const rule = pageRule(themeCss(files), "menu");
    expect(rule).not.toContain(BACKGROUND_IMAGE.path);
    expect(rule).not.toContain("background-attachment");
    expect(rule).not.toContain("background-position");
  });

  it("a page id attribute is on every page, and none is on the not-found page", () => {
    for (const page of themedDocument().tenant.pages) {
      const path = page.route === "/" ? "/index.html" : `${page.route}.html`;
      expect(files.get(path), path).toContain(`<body data-cms-page="${page.id}">`);
    }
    expect(files.get("/404.html")).not.toContain("data-cms-page");
  });

  it("only the theme file changes: every page, the not-found page and the headers are byte-identical", () => {
    for (const [path, content] of baseline) {
      // The manifest lists the theme file's new hash; the HTML pages do not change at all.
      if (path === "/_cms/theme.css" || path === "/cms-release.json") continue;
      expect(files.get(path), path).toBe(content);
    }
    expect(themeCss(files)).not.toBe(themeCss(baseline));
    const a = renderRelease(input);
    const b = renderRelease(withBackgrounds(undefined));
    if (!a.ok || !b.ok) throw new Error("expected releases");
    expect(a.manifest.headerSets).toEqual(b.manifest.headerSets);
    expect(a.manifest.inlineScriptHashes).toEqual(b.manifest.inlineScriptHashes);
  });

  it("a site without a background still gives the page its own, and renderPage agrees with the release", () => {
    const plain = withBackgrounds({ lunch: { image: "https://images.example.test/p.webp" } }, () =>
      fixture("tenant-a"),
    );
    const files = filesOf(plain);
    expect(pageRule(themeCss(files), "lunch")).toBe(
      'body[data-cms-page="lunch"]{margin:0;font-family:system-ui,sans-serif;background:var(--cms-color-bg);background-color:var(--cms-color-bg);color:var(--cms-color-text);background-image:url("https://images.example.test/p.webp")}',
    );
    const html = files.get("/lunch.html")!;
    const page = renderPage(plain, "/lunch");
    expect(page.ok && page.html).toBe(html);
  });

  it("the page id cannot escape the attribute selector", () => {
    const document = themedDocument();
    const page = document.tenant.pages.find((candidate: any) => candidate.route === "/menu");
    page.id = 'bad"];background:red;/*';
    document.site.theme.pageBackgrounds = { [page.id]: { image: PAGE_IMAGE.path } };
    const files = filesOf(inputFor("tenant-a", { document, assets }));
    const css = themeCss(files);
    expect(css).not.toContain('bad"]');
    expect(css).toContain('body[data-cms-page="bad\\22 \\5d \\3b background\\3a red\\3b \\2f \\2a "]');
    expect(files.get("/menu.html")).toContain('data-cms-page="bad&quot;];background:red;/*"');
  });
});

describe("problems", () => {
  it("a key that is not a page id of the document is a render problem and no release", () => {
    const problems = problemsOf(withBackgrounds({ nowhere: { image: PAGE_IMAGE.path } }));
    expect(problems).toEqual([
      expect.objectContaining({ code: "invalid_document", path: "site.theme.pageBackgrounds.nowhere" }),
    ]);
  });

  it("a page route is not a page id", () => {
    const problems = problemsOf(withBackgrounds({ "/menu": { image: PAGE_IMAGE.path } }));
    expect(problems.map((p) => p.path)).toEqual(["site.theme.pageBackgrounds./menu"]);
  });

  it("an asset-path image that was not supplied is a theme_asset_missing problem at the page path", () => {
    const problems = problemsOf(
      withBackgrounds({ menu: { image: PAGE_IMAGE.path } }, themedDocument, { assets: THEME_ASSETS }),
    );
    expect(problems).toEqual([
      expect.objectContaining({ code: "theme_asset_missing", path: "site.theme.pageBackgrounds.menu.image" }),
    ]);
  });

  it("an https image needs no asset", () => {
    expect(() => filesOf(withBackgrounds({ menu: { image: "https://images.example.test/p.webp" } }))).not.toThrow();
  });
});

describe("schema", () => {
  const themeWith = (pageBackgrounds: unknown) => {
    const document = themedDocument();
    document.site.theme.pageBackgrounds = pageBackgrounds;
    return SiteDocumentSchema.safeParse(document);
  };
  const entries = (count: number) =>
    Object.fromEntries(
      Array.from({ length: count }, (_, i) => [`p${i}`, { image: "https://images.example.test/a.webp" }]),
    );

  it("accepts up to 32 entries and refuses 33", () => {
    expect(themeWith(entries(32)).success).toBe(true);
    const refused = themeWith(entries(33));
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((issue) => issue.path.join("."))).toContain("site.theme.pageBackgrounds");
  });

  it("refuses more than 32 entries at render time with a problem and no release", () => {
    const pageBackgrounds = entries(33);
    expect(problemsOf(withBackgrounds(pageBackgrounds)).some((p) => p.path === "site.theme.pageBackgrounds")).toBe(
      true,
    );
  });

  it("reuses the Background syntax: unknown keys, bad images and an empty page id are refused", () => {
    expect(themeWith({ menu: { image: "https://images.example.test/a.webp", color: "red" } }).success).toBe(false);
    expect(themeWith({ menu: { image: 'https://x.example.test/a"b' } }).success).toBe(false);
    expect(themeWith({ menu: { image: "/_cms/assets/nothex.webp" } }).success).toBe(false);
    expect(themeWith({ "": { image: "https://images.example.test/a.webp" } }).success).toBe(false);
    expect(themeWith({ menu: { image: "https://images.example.test/a.webp", size: "none" } }).success).toBe(false);
  });

  it("an existing document still parses with no pageBackgrounds key", () => {
    const parsed = SiteDocumentSchema.parse(themedDocument());
    expect("pageBackgrounds" in parsed.site.theme!).toBe(false);
  });
});

/** SHA-256 of each page without the current-page marker (the attribute and its rule), the 0.1.2 bytes otherwise. */
const hashesWithoutMarker = (files: readonly { path: string; content: Uint8Array }[]) =>
  Object.fromEntries(
    files
      .filter((f) => f.path.endsWith(".html"))
      .map((f) => [
        f.path,
        sha256Hex(
          new TextEncoder().encode(
            new TextDecoder()
              .decode(f.content)
              .replaceAll(' aria-current="page"', "")
              .replaceAll(SITE_CHROME_CURRENT_CSS, ""),
          ),
        ),
      ]),
  );

describe("golden: a document without the field keeps the accepted page bytes", () => {
  // Re-taken after every page gained its `data-cms-page` attribute, and after the site header and footer gained
  // their fixed part hooks. The not-found page has no page id, but it renders the chrome, so its bytes change too.
  const HASHES_0_1_2 = {
    "/404.html": "678e391d4e4443296164b9353f3bf76cc17308120dee13fd3d571b2334747dea",
    "/contact.html": "adec21ca781d81f6ddf7e26fb114d64aaf26c342267d46974a101531b14ec162",
    "/index.html": "c4aa71500d4d2ecef8e6cc94850296c0c614978ec70bade536f6d7e4637f6a48",
    "/lunch.html": "976b29cf92a6deb307941115993a9f396de22411540328fb468e81c4ba2dbeeb",
    "/members.html": "d607bab511cfaceb72b81cc56ddf29b1c7f29033ba75ea1fb8e5c82754aa84f1",
    "/menu.html": "c77e004c2da9e41b2989b4d1c53bef6f88ded264f5d76f16f2d3d3c75a768506",
  };

  it("every page of the themed document has the accepted bytes when the field is absent", () => {
    const result = renderRelease(inputFor("tenant-a", { document: themedDocument(), assets: THEME_ASSETS }));
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const hashes = hashesWithoutMarker(result.files);
    expect(hashes).toEqual(HASHES_0_1_2);
  });

  it("an entry for one page changes no page's bytes", () => {
    const result = renderRelease(withBackgrounds({ menu: { image: PAGE_IMAGE.path } }));
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(hashesWithoutMarker(result.files)).toEqual(HASHES_0_1_2);
  });
});
