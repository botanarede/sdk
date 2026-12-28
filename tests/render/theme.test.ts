/**
 * Theme capabilities the render engine emits (page background, hosted fonts, second accent, section
 * surfaces), the `assets` input, and the guarantee that a document without the new fields renders as before.
 * Synthetic data and synthetic font bytes only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderRelease, renderPage, type RenderInput } from "../../src/react/render/index.js";
import { sha256Hex } from "../../src/render/hash.js";
import { SITE_CHROME_CURRENT_CSS } from "../../src/react/render/site-chrome.js";
import { HEADING_STYLE_SELECTOR, LINK_STYLE_SELECTOR } from "../../src/schema/theme-style-selectors.js";
import { headingStyle, linkStyle } from "../../src/react/components/helpers.js";
import {
  BACKGROUND_IMAGE,
  CONFIG_REVISION,
  CSP_ORIGINS_PRE_SPLIT,
  DISPLAY_FONT,
  FIXTURES,
  FREE_FONT,
  THEME_ASSETS,
  assetFile,
  fixture,
  inputFor,
  themedDocument,
} from "./render-helpers.js";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function themed(overrides: Partial<RenderInput> = {}, mutate?: (doc: Record<string, any>) => void): RenderInput {
  const document = themedDocument();
  mutate?.(document);
  return inputFor("tenant-a", { document, assets: THEME_ASSETS, ...overrides });
}

function rendered(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return { ...result, byPath: new Map(result.files.map((file) => [file.path, file])) };
}

const themeStyle = (byPath: ReadonlyMap<string, { content: Uint8Array }>) =>
  text(byPath.get("/_cms/theme.css")!.content);
const homeStyle = (input: RenderInput) => themeStyle(rendered(input).byPath);
const allTokenStyle = () => {
  const document = JSON.parse(readFileSync(join(FIXTURES, "theme-tokens.json"), "utf8"));
  return homeStyle(inputFor("tenant-a", { document }));
};

function problemsOf(input: RenderInput) {
  const result = renderRelease(input);
  if (result.ok) throw new Error("expected a render problem");
  return result.problems;
}

/** A tenant-a document with only the given new theme tokens (plus optional site colours). */
function withTokens(theme: Record<string, unknown>, colors?: Record<string, string>): RenderInput {
  const document = fixture("tenant-a");
  document.site.theme = theme;
  if (colors) document.site.colors = { ...document.site.colors, ...colors };
  return inputFor("tenant-a", { document });
}

describe("page background", () => {
  it("emits the image properties on body and keeps the colour token as the fallback", () => {
    const style = homeStyle(themed());
    expect(style).toContain(
      `body{margin:0;font-family:var(--cms-font-body, system-ui,sans-serif);background-color:var(--cms-color-bg);color:var(--cms-color-text);background-image:url("${BACKGROUND_IMAGE.path}");background-size:cover;background-repeat:no-repeat;background-attachment:fixed;background-position:top}`,
    );
  });

  it("an image asset path that was not supplied is a theme_asset_missing problem and no release", () => {
    const problems = problemsOf(themed({ assets: [DISPLAY_FONT, FREE_FONT] }));
    expect(problems).toEqual([
      expect.objectContaining({ code: "theme_asset_missing", path: "site.theme.background.image" }),
    ]);
  });

  it("an https image needs no assets and emits only the properties that are set", () => {
    const input = inputFor("tenant-a", {
      document: (() => {
        const doc = fixture("tenant-a");
        doc.site.theme = { background: { image: "https://images.example.test/p.webp", size: "contain" } };
        return doc;
      })(),
    });
    expect(homeStyle(input)).toContain(
      'background-color:var(--cms-color-bg);color:var(--cms-color-text);background-image:url("https://images.example.test/p.webp");background-size:contain}',
    );
    expect(rendered(input).manifest.headerRules.some((rule) => rule.match === "/_cms/assets/**")).toBe(false);
  });
});

describe("hosted fonts with a free fallback", () => {
  it("one @font-face per entry with font-display:swap, the stacks in order and the heading rule", () => {
    const style = homeStyle(themed());
    expect(style).toContain(
      `@font-face{font-family:"Display Sample";src:url("${DISPLAY_FONT.path}") format("woff2");font-weight:400;font-style:normal;font-display:swap}`,
    );
    expect(style).toContain(
      `@font-face{font-family:"Free Sans";src:url("${FREE_FONT.path}") format("woff2");font-weight:100 900;font-style:normal;font-display:swap}`,
    );
    expect(style.match(/@font-face/g)).toHaveLength(2);
    expect(style).toContain('--cms-font-heading:"Display Sample", "Free Sans", sans-serif');
    expect(style).toContain('--cms-font-body:"Free Sans", sans-serif');
    expect(style).toContain("h1,h2,h3,h4,h5,h6{font-family:var(--cms-font-heading)}");
  });

  it("appends sans-serif when a stack names no generic family", () => {
    const style = homeStyle(
      themed({}, (doc) => {
        doc.site.theme.fonts = { body: ["Free Sans"] };
      }),
    );
    expect(style).toContain('--cms-font-body:"Free Sans", sans-serif');
    expect(style).not.toContain("--cms-font-heading");
    expect(style).not.toContain("h1,h2,h3");
  });

  it("section text reads the body font token and falls back to the same system stack", () => {
    const html = text(rendered(themed()).byPath.get("/members.html")!.content);
    expect(html).toContain("font-family:var(--cms-font-body, -apple-system, BlinkMacSystemFont,");
  });

  it("changing only the family names of a stack changes only the theme file, not the markup", () => {
    const before = rendered(themed());
    const after = rendered(
      themed({}, (doc) => {
        doc.site.theme.fonts.heading = ["Free Sans", "sans-serif"];
      }),
    );
    expect(themeStyle(after.byPath)).not.toBe(themeStyle(before.byPath));
    expect(after.byPath.get("/index.html")!.content).toEqual(before.byPath.get("/index.html")!.content);
  });

  it("a font face whose asset was not supplied, and a stack naming an unknown family, are render problems", () => {
    expect(problemsOf(themed({ assets: [FREE_FONT, BACKGROUND_IMAGE] }))).toEqual([
      expect.objectContaining({ code: "theme_asset_missing", path: "site.theme.fontFaces.0.src" }),
    ]);
    const unknown = problemsOf(
      themed({}, (doc) => {
        doc.site.theme.fonts.body = ["Free Sans", "Missing Family", "sans-serif"];
      }),
    );
    expect(unknown).toEqual([
      expect.objectContaining({ code: "theme_font_undefined", path: "site.theme.fonts.body.1" }),
    ]);
  });
});

describe("second accent", () => {
  it("emits the three variables with the documented defaults", () => {
    const only = (accent2: Record<string, string>) =>
      homeStyle(
        inputFor("tenant-a", {
          document: (() => {
            const doc = fixture("tenant-a");
            doc.site.colors = { ...doc.site.colors, ...accent2 };
            return doc;
          })(),
        }),
      );
    // Hover defaults to the accent-2 value, contrast to the page's accent contrast.
    expect(only({ accent2: "#c60" })).toContain(
      "--cms-color-accent-2:#c60;--cms-color-accent-2-hover:#c60;--cms-color-accent-2-contrast:#ffffff",
    );
    expect(only({ accent2: "#c60", accent2Hover: "#a40", accent2Contrast: "#000" })).toContain(
      "--cms-color-accent-2:#c60;--cms-color-accent-2-hover:#a40;--cms-color-accent-2-contrast:#000",
    );
    expect(only({ accent2: "#c60", accentContrast: "#eee" })).toContain("--cms-color-accent-2-contrast:#eee");
  });

  it("an unsafe value in an existing document is stripped like any other colour, not refused", () => {
    const style = homeStyle(
      inputFor("tenant-a", {
        document: (() => {
          const doc = fixture("tenant-a");
          doc.site.colors = { ...doc.site.colors, accent2: "#c60;}body{x:y", accent2Contrast: "red<" };
          return doc;
        })(),
      }),
    );
    // `;`, `{`, `}`, `<` and `>` are removed, so the value cannot end its declaration or open a rule.
    expect(style).toContain("--cms-color-accent-2:#c60bodyx:y;--cms-color-accent-2-hover:#c60bodyx:y;");
    expect(style).toContain("--cms-color-accent-2-contrast:red");
  });

  it("unset: no accent-2 variable is emitted", () => {
    expect(homeStyle(inputFor("tenant-a"))).not.toContain("accent-2");
  });
});

describe("section surfaces", () => {
  it("wraps only the section that names a surface and emits one scoped rule per used surface", () => {
    const { byPath } = rendered(themed());
    const home = text(byPath.get("/index.html")!.content);
    expect(home.match(/data-cms-surface="dark"/g)).toHaveLength(1); // the server markup
    expect(home).toContain('<div data-cms-surface="dark">');
    expect(home.match(/<div data-cms-surface=/g)).toHaveLength(1);
    const style = themeStyle(byPath);
    expect(style.match(/data-cms-surface="dark"/g)).toHaveLength(1); // the one scoped rule
    expect(style).toContain(
      '[data-cms-surface="dark"]{--cms-color-bg:#111111;--cms-color-text:#ffffff;--cms-color-text-muted:#cccccc;background-color:var(--cms-color-bg);color:var(--cms-color-text)}',
    );
    // Defined but unused: no rule.
    expect(style).not.toContain('[data-cms-surface="light"]');
    // A page whose sections name no surface has no wrapper (the style text is shared by every page).
    expect(text(byPath.get("/members.html")!.content)).not.toContain("<div data-cms-surface");
  });

  it("a section naming an undefined surface is a theme_surface_undefined problem", () => {
    const problems = problemsOf(
      themed({}, (doc) => {
        doc.tenant.pages.find((page: any) => page.route === "/members").sections[0].surface = "secondary";
      }),
    );
    expect(problems).toEqual([
      expect.objectContaining({ code: "theme_surface_undefined", path: "/members members-intro" }),
    ]);
  });

  it("renderPage gives the same wrapper and style as the release", () => {
    const input = themed();
    const page = renderPage(input, "/");
    expect(page.ok && page.html).toBe(text(rendered(input).byPath.get("/index.html")!.content));
  });
});

describe("release assets", () => {
  it("are release files with their SHA-256 and the immutable cache rule, plus the header rule", () => {
    const { byPath, manifest } = rendered(themed());
    for (const asset of THEME_ASSETS) {
      const written = byPath.get(asset.path)!;
      expect(written.content).toEqual(asset.content);
      expect(written.cache).toBe("immutable");
      expect(manifest.files[asset.path]).toEqual({
        sha256: sha256Hex(asset.content),
        bytes: asset.content.length,
        type: asset.type,
        cache: "immutable",
      });
    }
    expect(manifest.headerRules).toContainEqual({ match: "/_cms/assets/**", cache: "immutable" });
  });

  it("a wrong path pattern, a hash that does not match, a type that does not match or a duplicate: asset_invalid", () => {
    const good = assetFile("png", 9);
    const cases: Record<string, (typeof good)[]> = {
      pattern: [{ ...good, path: "/_cms/assets/not-a-hash.png" }],
      directory: [{ ...good, path: `/other/${good.path.split("/").pop()}` }],
      hash: [{ ...good, content: new Uint8Array([1, 2, 3]) }],
      type: [{ ...good, type: "image/webp" }],
      duplicate: [good, good],
    };
    for (const [name, assets] of Object.entries(cases)) {
      const problems = problemsOf(inputFor("tenant-a", { assets }));
      expect(
        problems.map((p) => p.code),
        name,
      ).toEqual(["asset_invalid"]);
    }
  });

  it("a null, undefined or non-object entry is an asset_invalid problem, never a crash", () => {
    for (const entry of [null, undefined, 42, "x"]) {
      for (const input of [
        inputFor("tenant-a", { assets: [entry] as never }),
        themed({ assets: [DISPLAY_FONT, entry] as never }),
      ]) {
        const codes = problemsOf(input).map((p) => p.code);
        expect(codes).toContain("asset_invalid");
      }
    }
    expect(problemsOf(inputFor("tenant-a", { assets: "nope" as never })).map((p) => p.code)).toEqual(["asset_invalid"]);
  });

  it("an asset the theme does not use is still written; without assets there is no assets rule", () => {
    const extra = assetFile("jpg", 5);
    const { byPath } = rendered(inputFor("tenant-a", { assets: [extra] }));
    expect(byPath.has(extra.path)).toBe(true);
    expect(rendered(inputFor("tenant-a")).manifest.headerRules.map((rule) => rule.match)).not.toContain(
      "/_cms/assets/**",
    );
  });
});

/**
 * Digest of every release file (path, then content hash), manifest included: the same shape the other byte
 * regressions pin.
 */
const digestOf = (files: readonly { path: string; sha256: string }[]) =>
  sha256Hex(files.map((file) => `${file.path} ${file.sha256}`).join("\n"));

const BODY_FONT_STACK =
  "-apple-system, BlinkMacSystemFont, &quot;Segoe UI&quot;, Roboto, &quot;Helvetica Neue&quot;, Arial, sans-serif";

describe("section heading tokens", () => {
  it.each([
    ["md", "1.5rem"],
    ["lg", "2.5rem"],
  ])("headings.size %s emits its fixed font size only", (size, css) => {
    const style = homeStyle(withTokens({ headings: { size } }));
    expect(style).toContain(`main [data-section-id] h2{font-size:${css}!important}`);
    expect(style).not.toContain("line-height:1");
    expect(style).not.toContain("margin-top:");
  });

  it("headings.size xl keeps the 3rem floor below the 768px SDK breakpoint and caps at 4rem", () => {
    const style = homeStyle(withTokens({ headings: { size: "xl" } }));
    expect(style).toContain(
      "main [data-section-id] h2{font-size:clamp(2.5rem, 4vw, 4rem)!important;line-height:1;letter-spacing:0.01em}",
    );
    expect(style).toContain("@media (max-width:768px){main [data-section-id] h2{font-size:3rem!important}}");
  });

  it("headings.size 2xl stays fixed at 4rem through 701px and uses the 3rem floor at 700px", () => {
    const style = homeStyle(withTokens({ headings: { size: "2xl" } }));
    expect(style).toContain("main [data-section-id] h2{font-size:4rem!important}");
    expect(style).toContain("@media (max-width:700px){main [data-section-id] h2{font-size:3rem!important}}");
    expect(style).not.toContain("clamp(");
  });

  it("colors.heading emits the root variable and the section-heading rule with a text fallback", () => {
    const style = homeStyle(withTokens({}, { heading: "#1f2937" }));
    expect(style).toContain("--cms-color-heading:#1f2937");
    expect(style).toContain(
      'main [data-section-id] h2[style*="font-size:1.5rem;font-weight:700;margin-bottom:1.5rem;color:var(--cms-color-text)"]{color:var(--cms-color-heading, var(--cms-color-text))!important}',
    );
  });

  it("a surface heading is emitted only in that surface's rule and the heading rule falls back to text", () => {
    const style = homeStyle(
      themed({}, (doc) => {
        doc.site.theme.surfaces.dark.heading = "#abcdef";
        doc.site.theme.surfaces.light.heading = "#123456";
      }),
    );
    expect(style).toContain(
      '[data-cms-surface="dark"]{--cms-color-bg:#111111;--cms-color-text:#ffffff;--cms-color-text-muted:#cccccc;--cms-color-heading:#abcdef;background-color:var(--cms-color-bg);color:var(--cms-color-text)}',
    );
    expect(style).not.toContain("#123456");
    expect(style).toContain("color:var(--cms-color-heading, var(--cms-color-text))!important");
    expect(style).not.toContain(":root{--cms-color-heading:#abcdef");
  });

  it("surface headingSize overrides the global size only inside that surface", () => {
    const style = homeStyle(
      themed({}, (doc) => {
        doc.site.theme.headings = { size: "xl" };
        doc.site.theme.surfaces.dark.headingSize = "2xl";
      }),
    );
    expect(style).toContain(
      'main [data-cms-surface="dark"] [data-section-id] h2{font-size:4rem!important}@media (max-width:700px){main [data-cms-surface="dark"] [data-section-id] h2{font-size:3rem!important}}',
    );
    expect(style).toContain("main [data-section-id] h2{font-size:clamp(2.5rem, 4vw, 4rem)!important");
    expect(style).not.toContain('main [data-cms-surface="light"] [data-section-id] h2{font-size:4rem');
  });

  it("no heading colour set anywhere means no heading colour rule", () => {
    expect(homeStyle(withTokens({ headings: { size: "lg" } }))).not.toContain("--cms-color-heading");
  });

  it("strips CSS delimiters from a heading colour when the stylesheet is written", () => {
    const style = homeStyle(withTokens({}, { heading: "#112233;body{display:none" }));
    expect(style).toContain("--cms-color-heading:#112233bodydisplay:none");
    expect(style).not.toContain("--cms-color-heading:#112233;body{display:none}");
  });
});

describe("balanced heading-size CSS", () => {
  it("keeps the exact global xl and surface 2xl fragments followed by their next rules", () => {
    const style = allTokenStyle();
    expect(style).toContain(
      'main [data-section-id] h2{font-size:clamp(2.5rem, 4vw, 4rem)!important;line-height:1;letter-spacing:0.01em}@media (max-width:768px){main [data-section-id] h2{font-size:3rem!important}}main [data-section-id] h2[style*="font-size:1.5rem;font-weight:700;margin-bottom:1.5rem;color:var(--cms-color-text)"]{color:var(--cms-color-heading, var(--cms-color-text))!important}',
    );
    expect(style).toContain(
      'main [data-cms-surface="dark"] [data-section-id] h2{font-size:4rem!important}@media (max-width:700px){main [data-cms-surface="dark"] [data-section-id] h2{font-size:3rem!important}}[data-cms-surface="light"]{--cms-color-heading:#112233;background-color:var(--cms-color-bg);color:var(--cms-color-text)}',
    );
  });

  it("never goes negative and ends at zero brace depth over the whole all-token theme", () => {
    const style = allTokenStyle();
    let depth = 0;
    let minimum = 0;
    for (const char of style) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      minimum = Math.min(minimum, depth);
    }
    expect(minimum).toBe(0);
    expect(depth).toBe(0);
  });
});

describe("section layout tokens", () => {
  it("sectionSpacing md emits 2rem block padding and no media rule", () => {
    const style = homeStyle(withTokens({ layout: { sectionSpacing: "md" } }));
    expect(style).toContain("main [data-section-id]{padding-top:2rem!important;padding-bottom:2rem!important}");
    expect(style).not.toContain("@media (max-width:768px){main [data-section-id]{padding-top:");
  });

  it("sectionSpacing lg emits 4rem block padding and 2.5rem below 768px, keeping inline 1rem sides", () => {
    const style = homeStyle(withTokens({ layout: { sectionSpacing: "lg" } }));
    expect(style).toContain("main [data-section-id]{padding-top:4rem!important;padding-bottom:4rem!important}");
    expect(style).toContain(
      "@media (max-width:768px){main [data-section-id]{padding-top:2.5rem!important;padding-bottom:2.5rem!important}}",
    );
    expect(style).not.toContain("padding-left");
    expect(style).not.toContain("padding-right");
  });

  it.each([
    ["none", "0"],
    ["sm", "1.75rem"],
    ["lg", "4rem"],
  ])("sectionGap %s puts %s between consecutive top-level blocks of main", (sectionGap, gap) => {
    const style = homeStyle(withTokens({ layout: { sectionGap } }));
    expect(style).toContain(`main>*+*{margin-top:${gap}!important}`);
  });

  it.each([
    ["none", "0"],
    ["sm", "1.75rem"],
    ["lg", "4rem"],
  ])("heroGap %s puts %s after the top-level block containing the carousel only", (heroGap, gap) => {
    const style = homeStyle(withTokens({ layout: { heroGap } }));
    expect(style).toContain(
      `main>[aria-roledescription="carousel"]+*,main>*:has([aria-roledescription="carousel"])+*{margin-top:${gap}!important}`,
    );
    expect(style).not.toContain("main>*+*{margin-top:");
  });

  it.each([
    ["sm", "lg", "4rem"],
    ["lg", "sm", "4rem"],
    ["sm", "sm", "1.75rem"],
  ])("sectionGap %s with heroGap %s uses the larger %s after the hero", (sectionGap, heroGap, gap) => {
    const style = homeStyle(withTokens({ layout: { sectionGap, heroGap } }));
    expect(style).toContain(
      `main>[aria-roledescription="carousel"]+*,main>*:has([aria-roledescription="carousel"])+*{margin-top:${gap}!important}`,
    );
  });

  it("no heroGap emits no hero-specific margin", () => {
    expect(homeStyle(withTokens({ layout: { sectionGap: "sm" } }))).not.toContain(
      'main>[aria-roledescription="carousel"]',
    );
  });
});

describe("text link tokens", () => {
  it.each([
    ["accent", "var(--cms-color-accent)"],
    ["accent2", "var(--cms-color-accent-2)"],
    ["text", "var(--cms-color-text)"],
  ])("links.color %s reads the named token", (color, variable) => {
    const style = homeStyle(withTokens({ links: { color } }));
    expect(style).toContain(`${LINK_STYLE_SELECTOR}{color:${variable}!important}`);
    expect(style).not.toContain("text-decoration:none!important");
    expect(style).not.toContain("text-decoration:underline!important");
  });

  it("links.underline none emits only the base rule", () => {
    const style = homeStyle(withTokens({ links: { underline: "none" } }));
    expect(style).toContain(`${LINK_STYLE_SELECTOR}{text-decoration:none!important}`);
    expect(style).not.toContain(":hover");
  });

  it("links.underline hover adds a hover and focus rule", () => {
    const style = homeStyle(withTokens({ links: { color: "accent2", underline: "hover" } }));
    expect(style).toContain(
      `${LINK_STYLE_SELECTOR}{color:var(--cms-color-accent-2)!important;text-decoration:none!important}`,
    );
    expect(style).toContain(
      `${LINK_STYLE_SELECTOR}:hover,${LINK_STYLE_SELECTOR}:focus{text-decoration:underline!important}`,
    );
  });

  it("links.underline always underlines without a hover rule", () => {
    const style = homeStyle(withTokens({ links: { underline: "always" } }));
    expect(style).toContain(`${LINK_STYLE_SELECTOR}{text-decoration:underline!important}`);
    expect(style).not.toContain(":hover");
  });

  it("an empty links object emits nothing", () => {
    expect(homeStyle(withTokens({ links: {} }))).not.toContain(LINK_STYLE_SELECTOR);
  });
});

describe("inline-style selector hooks", () => {
  it("pins the serialized headingStyle the heading colour rule selects", () => {
    const markup = renderToStaticMarkup(createElement("h2", { style: headingStyle }));
    const serialized = /style="([^"]*)"/.exec(markup)![1]!;
    expect(serialized).toBe("font-size:1.5rem;font-weight:700;margin-bottom:1.5rem;color:var(--cms-color-text)");
    expect(HEADING_STYLE_SELECTOR).toBe(`[style*="${serialized}"]`);
  });

  it("pins the serialized linkStyle the link rules select", () => {
    const markup = renderToStaticMarkup(createElement("a", { style: linkStyle }));
    const serialized = /style="([^"]*)"/.exec(markup)![1]!;
    expect(serialized).toBe("color:var(--cms-color-accent);text-decoration:none");
    expect(LINK_STYLE_SELECTOR).toBe(`a[style*="${serialized}"]`);
  });
});

describe("documents without the new fields", () => {
  /**
   * Undoes the accepted changes (`var(--cms-font-body, <stack>)` back to `<stack>` in the inline section style, and the
   * current-page marker: the `aria-current` attribute and its rule) and
   * rebuilds the manifest entries of the changed pages, then digests the result. The digest pins the pages as they
   * are now: each carries the `data-cms-page` attribute its theme rules are keyed on, the chrome carries its fixed
   * part hooks, and the manifest carries the theme CSS contract.
   */
  function digestBeforeBodyFont(input: RenderInput): string {
    const { files, manifest } = rendered(input);
    const files2 = files
      .filter((file) => file.path !== "/cms-release.json")
      .map((file) => {
        if (!file.path.endsWith(".html")) return file;
        const content = new TextEncoder().encode(
          text(file.content)
            .replaceAll(`var(--cms-font-body, ${BODY_FONT_STACK})`, BODY_FONT_STACK)
            // The current page's link carries `aria-current` and the page gets its marker rule.
            .replaceAll(' aria-current="page"', "")
            .replaceAll(SITE_CHROME_CURRENT_CSS, ""),
        );
        return { ...file, content, sha256: sha256Hex(content) };
      });
    const rebuilt = {
      ...manifest,
      files: Object.fromEntries(
        files2.map((file) => [
          file.path,
          { ...manifest.files[file.path], sha256: file.sha256, bytes: file.content.length },
        ]),
      ),
    };
    const manifestBytes = new TextEncoder().encode(`${JSON.stringify(rebuilt, null, 2)}\n`);
    // The engine lists the manifest last, after the sorted files.
    return digestOf([...files2, { path: "/cms-release.json", sha256: sha256Hex(manifestBytes) }]);
  }

  it("every file but the text file and the manifest keeps its bytes", () => {
    const pageDigest = (name: "tenant-a" | "tenant-b") =>
      digestOf(
        rendered(inputFor(name, { cspOrigins: CSP_ORIGINS_PRE_SPLIT })).files.filter(
          (file) => !file.path.startsWith("/_cms/text/") && file.path !== "/cms-release.json",
        ),
      );
    expect(pageDigest("tenant-a")).toBe("1ac66585e211c683b7160bcf338f50d3dcc55963840aba1743cece5224974e7e");
    expect(pageDigest("tenant-b")).toBe("b1abca913a37d6e15aaa0499f0d123fd9f54b8e0a22ce7696bab5d812f6ab9d2");
  });

  it("the files and manifest keep the accepted bytes except the inline body font stack and the current-page marker", () => {
    const csp = CSP_ORIGINS_PRE_SPLIT;
    expect(digestBeforeBodyFont(inputFor("tenant-a", { cspOrigins: csp }))).toBe(
      // Re-taken after the theme CSS moved from each page's inline `<style>` to the shared `/_cms/theme.css`, after
      // every page gained its page id attribute, the chrome its part hooks and the manifest its theme CSS contract.
      // Re-taken because the release gained the text file `/_cms/text/<locale>.json`, its manifest entry and header rule.
      "58f06a98dc218d81bce0a34d6512d92354a2b45dde9917fafcc4b9a815dcfd11",
    );
    expect(digestBeforeBodyFont(inputFor("tenant-b", { cspOrigins: csp }))).toBe(
      // Re-taken after the theme CSS moved to the shared file, the page id attribute landed and the manifest gained
      // the theme CSS contract.
      // Re-taken because the release gained the text file `/_cms/text/<locale>.json`, its manifest entry and header rule.
      "a4b1b4b8c683134015522010fded14b30479a60db40b36fbef8909720cb03735",
    );
    // The hello-world template (no theme), digest taken with the same synthetic engine files and identity.
    const helloWorld = JSON.parse(readFileSync(join(__dirname, "../../src/templates/hello-world.json"), "utf8"));
    // The template sets theme options by design; the pin is of the document with them removed.
    expect(helloWorld.site.theme.motion).toBe("standard");
    delete helloWorld.site.theme;
    for (const page of helloWorld.tenant.pages)
      for (const section of page.sections) {
        delete section.surface;
        delete section.props.surface;
        delete section.props.cardSurface;
      }
    const helloDigest = digestBeforeBodyFont(
      inputFor("tenant-a", {
        document: helloWorld,
        identity: { tenantId: "hello-world", revision: 7, configRevision: CONFIG_REVISION, kind: "full" },
      }),
    );
    // Re-taken because the release gained the text file `/_cms/text/<locale>.json`, its manifest entry and header rule.
    expect(helloDigest).toBe("8fdcf0a06aafcf19cdf5c0001c90242ab7d56557f09c6f47793037c55ecf06d6");
    // And the change itself is real: the section markup carries the token.
    const home = text(rendered(inputFor("tenant-a")).byPath.get("/index.html")!.content);
    expect(home).toContain(`var(--cms-font-body, ${BODY_FONT_STACK})`);
  });

  it("the style text is the old text, and a theme changes no security header", () => {
    expect(homeStyle(inputFor("tenant-a"))).toBe(
      ":root{--cms-color-bg:#ffffff;--cms-color-surface:#f9fafb;--cms-color-border:#e5e7eb;--cms-color-text:#111827;--cms-color-text-muted:#6b7280;--cms-color-accent:#7c3aed;--cms-color-accent-hover:#6d28d9;--cms-color-accent-contrast:#ffffff}body{margin:0;font-family:system-ui,sans-serif;background:var(--cms-color-bg);color:var(--cms-color-text)}",
    );
    expect(rendered(themed()).manifest.headerSets).toEqual(rendered(inputFor("tenant-a")).manifest.headerSets);
    expect(rendered(themed()).manifest.inlineScriptHashes).toEqual(
      rendered(inputFor("tenant-a")).manifest.inlineScriptHashes,
    );
  });
});
