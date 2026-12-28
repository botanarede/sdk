/**
 * Theme schema: the optional `site.theme`, the second-accent colour keys and the section `surface`.
 * Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import {
  SiteDocumentSchema,
  ThemeSchema,
  THEME_FIELD_CLASSES,
  type ThemeFieldClass,
} from "../../src/schema/site-document.js";
import { SectionSchema } from "../../src/schema/tenant-config.js";
import { RENDER_PROBLEM_CODES } from "../../src/contracts/index.js";
import { THEME_FIELD_CLASSES as ROOT_THEME_FIELD_CLASSES } from "../../src/core/index.js";
import { THEME_FIELD_CLASSES as RENDER_THEME_FIELD_CLASSES } from "../../src/render/index.js";
import { resolve } from "../../src/resolution/index.js";
import { fixture, themedDocument } from "../render/render-helpers.js";

const HASH = "a".repeat(64);
const woff2 = `/_cms/assets/${HASH}.woff2`;
const webp = `/_cms/assets/${HASH}.webp`;

const themeOf = (patch: Record<string, unknown>) => ThemeSchema.safeParse(patch);

describe("theme field classes", () => {
  const fields = Object.keys(ThemeSchema.shape).sort();

  it("classifies every theme field exactly once and is frozen", () => {
    expect(ROOT_THEME_FIELD_CLASSES).toBe(THEME_FIELD_CLASSES);
    expect(RENDER_THEME_FIELD_CLASSES).toBe(THEME_FIELD_CLASSES);
    expect(Object.isFrozen(THEME_FIELD_CLASSES)).toBe(true);
    expect(Object.keys(THEME_FIELD_CLASSES).sort()).toEqual(fields);
    for (const field of fields) {
      const classification: unknown = THEME_FIELD_CLASSES[field as keyof typeof THEME_FIELD_CLASSES];
      expect(["token", "structural"] satisfies readonly ThemeFieldClass[]).toContain(classification);
      expect(typeof classification).toBe("string");
    }
  });

  it("marks CSS-only fields token and markup-changing fields structural", () => {
    expect(THEME_FIELD_CLASSES).toEqual({
      fontFaces: "token",
      fonts: "token",
      background: "token",
      pageBackgrounds: "token",
      surfaces: "token",
      header: "structural",
      footer: "structural",
      hero: "token",
      layout: "token",
      headings: "token",
      links: "token",
      motion: "structural",
    });
  });

  // Regression: a new ThemeSchema field must fail this test, not silently ship without a release class.
  it("has a key for every schema field", () => {
    for (const field of fields) expect(THEME_FIELD_CLASSES).toHaveProperty(field);
  });
});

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
    ["a surface heading colour with a semicolon", { surfaces: { dark: { heading: "#000;color:red" } } }],
    ["a surface heading colour with url(", { surfaces: { dark: { heading: "url(x)" } } }],
    ["a surface heading colour with a brace", { surfaces: { dark: { heading: "red}body{x" } } }],
    ["an unknown surface colour key", { surfaces: { dark: { background: "#000" } } }],
    ["a surface heading size outside the closed set", { surfaces: { dark: { headingSize: "3xl" } } }],
    ["a heading size outside the closed set", { headings: { size: "3xl" } }],
    ["an unknown headings key", { headings: { color: "#000" } }],
    ["a hero title size outside the closed set", { hero: { titleSize: "2xl" } }],
    ["a mobile hero title size outside the closed set", { hero: { titleSizeMobile: "2xl" } }],
    ["a hero gap outside the closed set", { layout: { heroGap: "md" } }],
    ["a link colour outside the closed set", { links: { color: "accentHover" } }],
    ["a link underline outside the closed set", { links: { underline: "focus" } }],
    ["an unknown links key", { links: { weight: "bold" } }],
    ["section spacing outside the closed set", { layout: { sectionSpacing: "xl" } }],
    ["a section gap outside the closed set", { layout: { sectionGap: "md" } }],
    ["an unknown layout key", { layout: { sectionPadding: "md" } }],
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
        surfaces: {
          primary: { bg: "rgb(0, 0, 0)", heading: "#123456", headingSize: "2xl" },
          secondary: {},
          dark: {},
          light: { accent2: "#c60", heading: "rgb(1 2 3)" },
        },
        headings: { size: "xl" },
        links: { color: "accent2", underline: "hover" },
        layout: { contentWidth: 1200, sectionSpacing: "lg", sectionGap: "sm", heroGap: "lg" },
        hero: { titleSize: "lg2", titleSizeMobile: "md" },
      }).success,
    ).toBe(true);
  });

  it.each(["md", "lg", "xl", "2xl"])("accepts every heading size %s and only those", (size) => {
    expect(themeOf({ headings: { size } }).success).toBe(true);
  });

  it.each([
    ["accent", "none"],
    ["accent2", "hover"],
    ["text", "always"],
  ])("accepts the link colour %s and underline %s", (color, underline) => {
    expect(themeOf({ links: { color, underline } }).success).toBe(true);
  });

  it.each([
    ["md", "none"],
    ["lg", "sm"],
    ["lg", "lg"],
  ])("accepts section spacing %s with gap %s", (sectionSpacing, sectionGap) => {
    expect(themeOf({ layout: { sectionSpacing, sectionGap } }).success).toBe(true);
  });

  it.each(["none", "sm", "lg"])("accepts heroGap %s", (heroGap) => {
    expect(themeOf({ layout: { heroGap } }).success).toBe(true);
  });

  it("refuses a section surface outside the closed set", () => {
    expect(SectionSchema.safeParse({ id: "a", type: "Text", surface: "neon" }).success).toBe(false);
    expect(SectionSchema.safeParse({ id: "a", type: "Text", surface: "light" }).success).toBe(true);
  });

  it("colours stay free strings: an existing document with any accent2 value still parses (the engine strips it)", () => {
    const doc = fixture("tenant-a");
    for (const value of ["#c60;x:y", "url(x)", 'red"', "#c60"]) {
      doc.site.colors = { accent2: value, accent2Hover: value, accent2Contrast: value };
      expect(SiteDocumentSchema.safeParse(doc).success).toBe(true);
    }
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
