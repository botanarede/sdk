/**
 * Theme capabilities the render engine emits (page background, hosted fonts, second accent, section
 * surfaces), the `assets` input, and the guarantee that a document without the new fields renders as before.
 * Synthetic data and synthetic font bytes only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderRelease, renderPage, type RenderInput } from "../../src/react/render/index.js";
import { sha256Hex } from "../../src/render/hash.js";
import { SITE_CHROME_CURRENT_CSS } from "../../src/react/render/site-chrome.js";
import {
  BACKGROUND_IMAGE,
  CONFIG_REVISION,
  CSP_ORIGINS_PRE_SPLIT,
  DISPLAY_FONT,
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

function problemsOf(input: RenderInput) {
  const result = renderRelease(input);
  if (result.ok) throw new Error("expected a render problem");
  return result.problems;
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

describe("documents without the new fields", () => {
  /**
   * Undoes the accepted changes (`var(--cms-font-body, <stack>)` back to `<stack>` in the inline section style, and the
   * current-page marker: the `aria-current` attribute and its rule) and
   * rebuilds the manifest entries of the changed pages, then digests the result. The digest pins the pages as they
   * are now: each carries the `data-cms-page` attribute its theme rules are keyed on.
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

  it("the files and manifest keep the accepted bytes except the inline body font stack and the current-page marker", () => {
    const csp = CSP_ORIGINS_PRE_SPLIT;
    expect(digestBeforeBodyFont(inputFor("tenant-a", { cspOrigins: csp }))).toBe(
      // Re-taken after the theme CSS moved from each page's inline `<style>` to the shared `/_cms/theme.css`, and
      // after every page gained its page id attribute.
      "ed7c013059641f074cfd2ef8da059e249ad08ed4441422953cf4041c36491a34",
    );
    expect(digestBeforeBodyFont(inputFor("tenant-b", { cspOrigins: csp }))).toBe(
      // Re-taken after the theme CSS moved to the shared file and the page id attribute landed.
      "3f7dd20736bd3b4920354a5a39709f6dfd8a52b47991675ea4b61001e66145a8",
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
    expect(helloDigest).toBe("37a6617566a5a14c6d3ab4afcf51800743441b3f480c3932d6a848d01427512d");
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
