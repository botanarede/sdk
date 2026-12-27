/**
 * Per-page background (`site.theme.pageBackgrounds`): a page with an entry carries that background in its own HTML,
 * every other page is unchanged, bad keys and missing assets are render problems, and a document without the field
 * renders byte for byte as before. Synthetic data and synthetic image bytes only.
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

const bodyRule = (html: string) => /body\{margin:0;[^}]*\}/.exec(html)![0];
const themeCss = (files: ReadonlyMap<string, string>) => files.get("/_cms/theme.css")!;

function problemsOf(input: RenderInput) {
  const result = renderRelease(input);
  if (result.ok) throw new Error("expected a render problem");
  return result.problems;
}

describe("page with and without an override", () => {
  const input = withBackgrounds({ menu: { image: PAGE_IMAGE.path, size: "contain", repeat: "repeat-x" } });
  const files = filesOf(input);
  const baseline = filesOf(withBackgrounds(undefined));

  it("the page with an entry carries its own background, with colors.bg as the fallback", () => {
    expect(bodyRule(files.get("/menu.html")!)).toBe(
      `body{margin:0;font-family:var(--cms-font-body, system-ui,sans-serif);background:var(--cms-color-bg);background-color:var(--cms-color-bg);color:var(--cms-color-text);background-image:url("${PAGE_IMAGE.path}");background-size:contain;background-repeat:repeat-x}`,
    );
  });

  it("the entry replaces the site background: no property of it leaks into the page", () => {
    const rule = bodyRule(files.get("/menu.html")!);
    expect(rule).not.toContain(BACKGROUND_IMAGE.path);
    expect(rule).not.toContain("background-attachment");
    expect(rule).not.toContain("background-position");
  });

  it("every other page and the not-found page are byte-identical to the render without the field", () => {
    for (const [path, html] of baseline) {
      // The manifest lists each file's hash, so it differs by exactly the page that changed.
      if (path === "/menu.html" || path === "/cms-release.json") continue;
      expect(files.get(path), path).toBe(html);
    }
    expect(files.get("/menu.html")).not.toBe(baseline.get("/menu.html"));
    expect(bodyRule(themeCss(files))).toContain(`url("${BACKGROUND_IMAGE.path}")`);
  });

  it("only the style text of the page changes, and the security headers and script hashes stay", () => {
    const strip = (html: string) => html.replace(/<style>[^<]*<\/style>/g, "");
    expect(strip(files.get("/menu.html")!)).toBe(strip(baseline.get("/menu.html")!));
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
    const html = filesOf(plain).get("/lunch.html")!;
    expect(bodyRule(html)).toBe(
      'body{margin:0;font-family:system-ui,sans-serif;background:var(--cms-color-bg);background-color:var(--cms-color-bg);color:var(--cms-color-text);background-image:url("https://images.example.test/p.webp")}',
    );
    const page = renderPage(plain, "/lunch");
    expect(page.ok && page.html).toBe(html);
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
  // SHA-256 of each page of the themed synthetic document, taken after the theme CSS moved to its own file.
  const HASHES_0_1_2 = {
    "/404.html": "91a5a4748db1b17bca0ea8f58e7eb5abd9a15c3601d58401501adcba2d67ea28",
    "/contact.html": "ef068e616345d87cc445d379428cf0a653c0fd85097bcf59894ba106a838f6e7",
    "/index.html": "8c2d2716079ddf67fb3e36914996414e0c1ca1c23a5f32a7ea0201b6e1fcb654",
    "/lunch.html": "0ed7cf4f77b970fda2caa299a190adafc9c38c451d4c6c52f185dea6af6ffd50",
    "/members.html": "9e3052739fbb950dd756b27d5781eb61c754b30a84e714c319981656f481a092",
    "/menu.html": "eb421d05c39069e97ead78e15d6ce1824a2def50896da45f7a8cd934e61c1944",
  };

  it("every page of the themed document has the accepted bytes when the field is absent", () => {
    const result = renderRelease(inputFor("tenant-a", { document: themedDocument(), assets: THEME_ASSETS }));
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const hashes = hashesWithoutMarker(result.files);
    expect(hashes).toEqual(HASHES_0_1_2);
  });

  it("an entry for one page changes the bytes of that page only", () => {
    const result = renderRelease(withBackgrounds({ menu: { image: PAGE_IMAGE.path } }));
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const hashes = hashesWithoutMarker(result.files);
    expect({ ...hashes, "/menu.html": HASHES_0_1_2["/menu.html"] }).toEqual(HASHES_0_1_2);
  });
});
