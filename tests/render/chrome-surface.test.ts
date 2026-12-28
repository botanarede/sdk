/**
 * Header and footer surfaces (`site.theme.header.surface`, `site.theme.footer.surface`): the chrome carries the
 * attribute and the surface's scoped rule, an undefined surface is a render problem, and a document without the
 * fields renders as before (the 0.1.3 digests are pinned in theme.test.ts). Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";
import { THEME_ASSETS, inputFor, themedDocument } from "./render-helpers.js";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function withChrome(chrome: Record<string, unknown> | undefined, base = themedDocument): RenderInput {
  const document = base();
  if (chrome) {
    const { surfaces, ...rest } = chrome as { surfaces?: Record<string, unknown> };
    document.site.theme = {
      ...document.site.theme,
      ...rest,
      surfaces: { ...document.site.theme.surfaces, ...surfaces },
    };
  }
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
const footerTag = (html: string) => /<footer [^>]*>/.exec(html)![0];
const themeStyle = (files: ReadonlyMap<string, string>) => files.get("/_cms/theme.css")!;

describe("header surface", () => {
  const files = filesOf(
    withChrome({
      header: { surface: "primary" },
      surfaces: { primary: { bg: "#112233", text: "#ffffff", border: "#445566", accent: "#ffcc00" } },
    }),
  );
  const home = files.get("/index.html")!;

  it("the header carries the attribute and the emitted rule sets the surface tokens and background", () => {
    expect(headerTag(home)).toContain('data-cms-surface="primary"');
    const style = themeStyle(files);
    expect(style).toContain(
      '[data-cms-surface="primary"]{--cms-color-bg:#112233;--cms-color-border:#445566;--cms-color-text:#ffffff;--cms-color-accent:#ffcc00;background-color:var(--cms-color-bg);color:var(--cms-color-text)}',
    );
  });

  it("the chrome rule takes the surface bg for the header and the sheet; links keep the accent token", () => {
    expect(home).toContain(
      ".site-header[data-cms-surface],.site-sheet[data-cms-surface]{background:var(--cms-color-bg);color:var(--cms-color-text)}",
    );
    expect(home).toContain(".site-nav a:hover,.site-sheet a:hover{color:var(--cms-color-accent)}");
  });

  it("the footer keeps its own colour", () => {
    expect(footerTag(home)).not.toContain("data-cms-surface");
    expect(footerTag(home)).toContain("background-color:var(--cms-color-surface)");
  });
});

describe("footer layout", () => {
  it("the theme's three layout reaches the footer and about sits below a divider", () => {
    const document = themedDocument();
    document.site.theme = { ...document.site.theme, footer: { layout: "three" } };
    document.site.footer = {
      brandName: "Synthetic",
      hours: [{ day: "Monday", value: "Closed" }],
      quickLinks: [{ label: "Docs", href: "/docs" }],
      social: [{ platform: "Example", url: "https://example.test/social", icon: "youtube" }],
      location: { heading: "Visit", address: "100 Example Avenue" },
      about: ["Synthetic about"],
    };
    const html = filesOf(inputFor("tenant-a", { document, assets: THEME_ASSETS })).get("/index.html")!;
    expect(footerTag(html)).toContain('data-footer-layout="three"');
    expect(html).toContain("data-footer-hours");
    expect(html).toContain("data-footer-location");
    expect(html).toContain("data-footer-about");
    expect(html).toContain("border-top:1px solid var(--cms-color-border)");
  });

  it("the theme's columns layout keeps the original column flow", () => {
    const document = themedDocument();
    document.site.theme = { ...document.site.theme, footer: { layout: "columns" } };
    document.site.footer = {
      brandName: "Synthetic",
      hours: [{ day: "Monday", value: "Closed" }],
      quickLinks: [{ label: "Docs", href: "/docs" }],
      location: { heading: "Visit", address: "100 Example Avenue" },
    };
    const html = filesOf(inputFor("tenant-a", { document, assets: THEME_ASSETS })).get("/index.html")!;
    expect(footerTag(html)).not.toContain("data-footer-layout");
    expect(html).toContain("data-footer-hours");
    expect(html).toContain("data-footer-location");
    expect(html).not.toContain("data-footer-brand");
    expect(html).not.toContain("data-footer-about");
  });

  it("a layout key in the footer settings cannot select the theme layout", () => {
    const document = themedDocument();
    document.site.footer = { brandName: "Synthetic", layout: "three" };
    const html = filesOf(inputFor("tenant-a", { document, assets: THEME_ASSETS })).get("/index.html")!;
    expect(footerTag(html)).not.toContain("data-footer-layout");
  });
});

describe("footer surface", () => {
  const files = filesOf(withChrome({ footer: { surface: "dark" } }));
  const home = files.get("/index.html")!;

  it("the footer carries the attribute and its background is the surface bg", () => {
    expect(footerTag(home)).toContain('data-cms-surface="dark"');
    expect(footerTag(home)).toContain("background-color:var(--cms-color-bg)");
    expect(footerTag(home)).not.toContain("var(--cms-color-surface)");
    expect(themeStyle(files)).toContain('[data-cms-surface="dark"]{');
  });

  it("the header keeps its own colour and gets no chrome surface rule", () => {
    expect(headerTag(home)).not.toContain("data-cms-surface");
    expect(home).not.toContain(".site-header[data-cms-surface]");
  });

  it("a surface key in the footer settings never sets the footer surface", () => {
    const document = themedDocument();
    document.site.footer = { ...document.site.footer, surface: "light" };
    const html = filesOf(inputFor("tenant-a", { document, assets: THEME_ASSETS })).get("/index.html")!;
    expect(footerTag(html)).not.toContain("data-cms-surface");
  });
});

describe("a surface the theme does not define", () => {
  it.each(["header", "footer"] as const)("is a theme_surface_undefined problem at site.theme.%s.surface", (part) => {
    expect(problemsOf(withChrome({ [part]: { surface: "secondary" } }))).toEqual([
      expect.objectContaining({ code: "theme_surface_undefined", path: `site.theme.${part}.surface` }),
    ]);
  });

  it("a name outside the closed set and an extra key are invalid_document problems", () => {
    for (const header of [{ surface: "neon" }, { surface: "dark", color: "#fff" }]) {
      expect(problemsOf(withChrome({ header })).map((problem) => problem.code)).toEqual(["invalid_document"]);
    }
  });
});

describe("a document without the fields", () => {
  it("renders no chrome surface markup or rule", () => {
    for (const html of filesOf(withChrome(undefined)).values()) {
      expect(html).not.toContain(".site-header[data-cms-surface]");
      expect(html).not.toMatch(/<(header|footer) [^>]*data-cms-surface/);
    }
  });

  it("empty header and footer objects render byte for byte as the document without them", () => {
    const baseline = filesOf(withChrome(undefined));
    const empty = filesOf(withChrome({ header: {}, footer: {} }));
    expect([...empty.keys()]).toEqual([...baseline.keys()]);
    for (const [path, html] of baseline) if (path !== "/cms-release.json") expect(empty.get(path), path).toBe(html);
  });

  it("the schema accepts the optional fields", () => {
    const document = themedDocument();
    document.site.theme.header = { surface: "dark" };
    expect(SiteDocumentSchema.safeParse(document).success).toBe(true);
  });

  it("the Content-Security-Policy inputs are unchanged by a chrome surface", () => {
    const plain = renderRelease(withChrome(undefined));
    const surfaced = renderRelease(withChrome({ header: { surface: "dark" }, footer: { surface: "light" } }));
    if (!plain.ok || !surfaced.ok) throw new Error("expected releases");
    expect(surfaced.manifest.headerSets).toEqual(plain.manifest.headerSets);
    expect(surfaced.manifest.inlineScriptHashes).toEqual(plain.manifest.inlineScriptHashes);
  });
});
