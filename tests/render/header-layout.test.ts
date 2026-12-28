/**
 * Header layout (`site.theme.header.logoSize`, `nav`, `navAlign`): each closed value renders its `data-*` attribute and
 * the SDK's own CSS rule; a document without the keys renders as before (the 0.1.3 digests are pinned in
 * theme.test.ts). Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";
import { THEME_ASSETS, inputFor, themedDocument } from "./render-helpers.js";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function withHeader(header: Record<string, unknown> | undefined, base = themedDocument): RenderInput {
  const document = base();
  if (header) document.site.theme = { ...document.site.theme, header };
  return inputFor("tenant-a", { document, assets: THEME_ASSETS });
}

function filesOf(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new Map(result.files.map((file) => [file.path, text(file.content)]));
}

function problemsOf(input: RenderInput) {
  const result = renderRelease(input);
  if (result.ok) throw new Error("expected a render problem");
  return result.problems;
}

const headerTag = (html: string) => /<header class="site-header"[^>]*>/.exec(html)![0];

describe("logo size", () => {
  it.each([
    ["sm", "3rem"],
    ["md", "5rem"],
    ["lg", "8rem"],
  ])("%s gives the logo %s", (logoSize, height) => {
    const html = filesOf(withHeader({ logoSize })).get("/index.html")!;
    expect(headerTag(html)).toContain(`data-logo="${logoSize}"`);
    expect(html).toContain(`.site-header[data-logo="${logoSize}"] .site-brand img{height:${height}}`);
  });
});

describe("logo size on a phone", () => {
  it("lg is capped at the md height below 769 px, after the lg rule so it wins", () => {
    const html = filesOf(withHeader({ logoSize: "lg" })).get("/index.html")!;
    const lg = html.indexOf('.site-header[data-logo="lg"] .site-brand img{height:8rem}');
    const cap = html.indexOf('@media (max-width:768px){.site-header[data-logo="lg"] .site-brand img{height:5rem}}');
    expect(lg).toBeGreaterThan(-1);
    expect(cap).toBeGreaterThan(lg);
  });
});

describe("menu position", () => {
  it.each(["end", "center"])("nav %s is an attribute", (nav) => {
    expect(headerTag(filesOf(withHeader({ nav })).get("/index.html")!)).toContain(`data-nav="${nav}"`);
  });

  it.each(["center", "bottom"])("navAlign %s is an attribute", (navAlign) => {
    expect(headerTag(filesOf(withHeader({ navAlign })).get("/index.html")!)).toContain(`data-nav-align="${navAlign}"`);
  });

  it("a centred menu is a three-column grid on wide screens and the bottom line aligns the menu to the end", () => {
    const html = filesOf(withHeader({ nav: "center", navAlign: "bottom" })).get("/index.html")!;
    expect(html).toContain(
      '@media (min-width:769px){.site-header[data-nav="center"]{display:grid;grid-template-columns:minmax(max-content,1fr) auto minmax(max-content,1fr)}',
    );
    expect(html).toContain('.site-header[data-nav-align="bottom"] .site-nav{align-self:flex-end}');
  });

  it("any key adds the overflow guard: the nav can shrink and each link stays on one line", () => {
    const html = filesOf(withHeader({ logoSize: "lg" })).get("/index.html")!;
    expect(html).toContain(".site-nav{min-width:0}.site-nav a{white-space:nowrap}");
    expect(html).toContain(".site-brand{flex-shrink:0}");
  });

  it("the menu button still replaces the inline menu below 769 px", () => {
    const html = filesOf(withHeader({ nav: "center" })).get("/index.html")!;
    expect(html).toContain("@media (max-width:768px){.site-nav{display:none}.site-menu-button{display:inline-flex}}");
    expect(html.indexOf("@media (min-width:769px)")).toBeGreaterThan(-1);
  });
});

describe("menu button", () => {
  const buttonOf = (html: string) => /<button[^>]*class="site-menu-button"[^>]*>[\s\S]*?<\/button>/.exec(html)![0];

  it("icon replaces the text with a hamburger and keeps the accessible label", () => {
    const html = filesOf(withHeader({ menuButton: "icon" })).get("/index.html")!;
    const button = buttonOf(html);
    expect(button).toMatch(/aria-label="[^"]+"/);
    expect(button).toContain("<svg");
  });

  it("text is the default and renders the same button as no option", () => {
    const baseline = buttonOf(filesOf(withHeader(undefined)).get("/index.html")!);
    expect(buttonOf(filesOf(withHeader({ menuButton: "text" })).get("/index.html")!)).toBe(baseline);
  });

  it("rejects a value outside the closed set", () => {
    expect(problemsOf(withHeader({ menuButton: "glyph" })).map((problem) => problem.code)).toEqual([
      "invalid_document",
    ]);
  });
});

describe("with the surface", () => {
  it("the layout keys and the surface compose on the same header", () => {
    const document = themedDocument();
    document.site.theme = {
      ...document.site.theme,
      surfaces: { ...document.site.theme.surfaces, dark: { bg: "#112233", text: "#ffffff", border: "#445566" } },
      header: { surface: "dark", logoSize: "lg", nav: "center", navAlign: "bottom" },
    };
    const html = filesOf(inputFor("tenant-a", { document, assets: THEME_ASSETS })).get("/index.html")!;
    const tag = headerTag(html);
    for (const part of ['data-cms-surface="dark"', 'data-logo="lg"', 'data-nav="center"', 'data-nav-align="bottom"'])
      expect(tag).toContain(part);
  });
});

describe("a value outside the closed set", () => {
  it.each([
    { logoSize: "xl" },
    { nav: "start" },
    { navAlign: "top" },
    { menuButton: "glyph" },
    { logoSize: "8rem" },
    { height: "9rem" },
  ])("%j is an invalid_document problem", (header) => {
    expect(problemsOf(withHeader(header)).map((problem) => problem.code)).toEqual(["invalid_document"]);
  });

  it("the schema accepts every value", () => {
    const document = themedDocument();
    document.site.theme.header = { logoSize: "md", nav: "end", navAlign: "center", menuButton: "icon" };
    expect(SiteDocumentSchema.safeParse(document).success).toBe(true);
  });
});

describe("a document without the keys", () => {
  it("renders no layout attribute or rule", () => {
    for (const html of filesOf(withHeader(undefined)).values()) {
      expect(html).not.toMatch(/data-(logo|nav|nav-align)=/);
      expect(html).not.toContain("min-width:769px");
      expect(html).not.toContain(".site-nav{min-width:0}");
    }
  });

  it("an empty header object renders byte for byte as the document without it", () => {
    const baseline = filesOf(withHeader(undefined));
    const empty = filesOf(withHeader({}));
    expect([...empty.keys()]).toEqual([...baseline.keys()]);
    for (const [path, html] of baseline) if (path !== "/cms-release.json") expect(empty.get(path), path).toBe(html);
  });

  it("the Content-Security-Policy inputs are unchanged by a layout", () => {
    const plain = renderRelease(withHeader(undefined));
    const laid = renderRelease(withHeader({ logoSize: "lg", nav: "center", navAlign: "bottom" }));
    if (!plain.ok || !laid.ok) throw new Error("expected releases");
    expect(laid.manifest.headerSets).toEqual(plain.manifest.headerSets);
    expect(laid.manifest.inlineScriptHashes).toEqual(plain.manifest.inlineScriptHashes);
  });
});
