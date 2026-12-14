/**
 * Story 21.2 schema: the optional `site.theme`, the second-accent colour keys and the section `surface`.
 * Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { SiteDocumentSchema, ThemeSchema } from "../../src/schema/site-document.js";
import { SectionSchema } from "../../src/schema/tenant-config.js";
import { RENDER_PROBLEM_CODES } from "../../src/contracts/index.js";
import { resolve } from "../../src/resolution/index.js";
import { fixture, themedDocument } from "../render/render-helpers.js";

const HASH = "a".repeat(64);
const woff2 = `/_cms/assets/${HASH}.woff2`;
const webp = `/_cms/assets/${HASH}.webp`;

const themeOf = (patch: Record<string, unknown>) => ThemeSchema.safeParse(patch);

describe("site document theme schema", () => {
  it("accepts the documented shape and keeps the values", () => {
    const parsed = SiteDocumentSchema.parse(themedDocument());
    expect(parsed.site.theme?.fonts?.heading).toEqual(["Display Sample", "Free Sans", "sans-serif"]);
    expect(parsed.site.theme?.surfaces?.dark?.bg).toBe("#111111");
    expect(parsed.tenant.pages[0]!.sections[0]!.surface).toBe("dark");
  });

  it("an existing document parses to the same output, with no theme and no surface key", () => {
    for (const name of ["tenant-a", "tenant-b"] as const) {
      const parsed = SiteDocumentSchema.parse(fixture(name));
      expect("theme" in parsed.site).toBe(false);
      expect(JSON.stringify(parsed)).not.toContain('"surface"');
    }
  });

  it.each([
    ["a family name with a quote", { fontFaces: [{ family: 'Bad"Name', src: woff2 }] }],
    ["a family name over 64 characters", { fontFaces: [{ family: "a".repeat(65), src: woff2 }] }],
    ["a font src that is not a woff2 asset path", { fontFaces: [{ family: "Sample", src: webp }] }],
    [
      "a font src outside /_cms/assets/",
      { fontFaces: [{ family: "Sample", src: "https://fonts.example.test/a.woff2" }] },
    ],
    ["a font weight outside 100-900", { fontFaces: [{ family: "Sample", src: woff2, weight: "450" }] }],
    [
      "a font weight range with a third number",
      { fontFaces: [{ family: "Sample", src: woff2, weight: "100 400 900" }] },
    ],
    ["a font style outside normal and italic", { fontFaces: [{ family: "Sample", src: woff2, style: "oblique" }] }],
    ["a generic family that is not last", { fonts: { body: ["sans-serif", "Sample"] } }],
    ["a family name with url(", { fonts: { body: ["url(x)"] } }],
    ["an empty stack", { fonts: { body: [] } }],
    ["a background image over http", { background: { image: "http://images.example.test/a.webp" } }],
    ["a background image that is a font asset", { background: { image: woff2 } }],
    ["a background image URL with a quote", { background: { image: 'https://images.example.test/a".webp' } }],
    ["a background size outside the enum", { background: { image: webp, size: "10px" } }],
    ["a background repeat outside the enum", { background: { image: webp, repeat: "space" } }],
    ["an unknown surface name", { surfaces: { neon: { bg: "#000" } } }],
    ["a surface colour with a semicolon", { surfaces: { dark: { bg: "#000;color:red" } } }],
    ["a surface colour with url(", { surfaces: { dark: { bg: "url(x)" } } }],
    ["a surface colour with a brace", { surfaces: { dark: { bg: "red}body{x" } } }],
    ["an unknown surface colour key", { surfaces: { dark: { background: "#000" } } }],
    ["an unknown theme key", { fontFamily: ["Sample"] }],
  ])("refuses %s", (_name, patch) => {
    expect(themeOf(patch).success).toBe(false);
  });

  it("accepts a weight range, italic, every enum value and the four surface names", () => {
    expect(
      themeOf({
        fontFaces: [{ family: "Sample", src: woff2, weight: "100 900", style: "italic" }],
        background: {
          image: "https://images.example.test/a.webp",
          size: "auto",
          repeat: "repeat-x",
          attachment: "scroll",
          position: "bottom right",
        },
        surfaces: { primary: { bg: "rgb(0, 0, 0)" }, secondary: {}, dark: {}, light: { accent2: "#c60" } },
      }).success,
    ).toBe(true);
  });

  it("refuses a section surface outside the closed set and an unsafe second-accent colour", () => {
    expect(SectionSchema.safeParse({ id: "a", type: "Text", surface: "neon" }).success).toBe(false);
    expect(SectionSchema.safeParse({ id: "a", type: "Text", surface: "light" }).success).toBe(true);
    const doc = fixture("tenant-a");
    for (const bad of ["#c60;x:y", "url(x)", 'red"']) {
      doc.site.colors = { accent2: bad };
      expect(SiteDocumentSchema.safeParse(doc).success).toBe(false);
    }
    doc.site.colors = { accent2: "#c60", accent2Hover: "#a40", accent2Contrast: "#fff" };
    expect(SiteDocumentSchema.safeParse(doc).success).toBe(true);
  });
});

describe("resolution and problem codes", () => {
  it("carries surface into the resolved instance only when the section sets one", () => {
    const parsed = SiteDocumentSchema.parse(themedDocument());
    const home = resolve(parsed.tenant, "/").slots[0]!.instances;
    expect(home[0]!.surface).toBe("dark");
    expect("surface" in home[1]!).toBe(false);
  });

  it("appends the new render problem codes", () => {
    for (const code of ["asset_invalid", "theme_asset_missing", "theme_surface_undefined", "theme_font_undefined"])
      expect(RENDER_PROBLEM_CODES).toContain(code);
  });
});
