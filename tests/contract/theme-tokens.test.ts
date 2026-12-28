import { describe, expect, it } from "vitest";
import {
  colorTokens,
  lightColors,
  darkColors,
  spacingTokens,
  typographyTokens,
  breakpointTokens,
  shadowTokens,
  borderRadiusTokens,
  themeTokens,
  createTailwindPreset,
} from "../../src/theme/index.js";
import type { ColorTokens, ThemeTokens } from "../../src/theme/index.js";
import { SURFACE_COLOR_KEYS } from "../../src/schema/site-document.js";
import { DESIGN_TOKEN_NAMES } from "../../src/design/patch.js";
import { describeRegistry } from "../../src/registry/index.js";

describe("Theme Tokens", () => {
  describe("colorTokens", () => {
    it("exports exactly the UX contract color token keys", () => {
      // UX component contract (2026-07-20).
      const uxContractKeys: (keyof ColorTokens)[] = [
        "bg",
        "surface",
        "border",
        "text",
        "textMuted",
        "accent",
        "accentHover",
        "accentContrast",
        // Second accent: optional tokens, emitted only when the site sets `colors.accent2`.
        "accent2",
        "accent2Hover",
        "accent2Contrast",
        // Current page's menu link: optional, emitted only when the site sets `colors.navActive`.
        "navActive",
        // Section heading colour: optional, emitted only when `colors.heading` or a surface heading is set.
        "heading",
        // Form field error colour: optional, emitted only when `colors.danger` or a surface danger is set.
        "danger",
      ];
      const actualKeys = Object.keys(colorTokens).sort();
      const expectedKeys = [...uxContractKeys].sort();
      expect(actualKeys).toEqual(expectedKeys);
    });

    it("uses CSS custom property references matching UX token names", () => {
      expect(colorTokens.bg).toBe("var(--cms-color-bg)");
      expect(colorTokens.surface).toBe("var(--cms-color-surface)");
      expect(colorTokens.border).toBe("var(--cms-color-border)");
      expect(colorTokens.text).toBe("var(--cms-color-text)");
      expect(colorTokens.textMuted).toBe("var(--cms-color-text-muted)");
      expect(colorTokens.accent).toBe("var(--cms-color-accent)");
      expect(colorTokens.accentHover).toBe("var(--cms-color-accent-hover)");
      expect(colorTokens.accentContrast).toBe("var(--cms-color-accent-contrast)");
      expect(colorTokens.accent2).toBe("var(--cms-color-accent-2)");
      expect(colorTokens.accent2Hover).toBe("var(--cms-color-accent-2-hover)");
      expect(colorTokens.accent2Contrast).toBe("var(--cms-color-accent-2-contrast)");
      expect(colorTokens.navActive).toBe("var(--cms-color-nav-active)");
      expect(colorTokens.heading).toBe("var(--cms-color-heading)");
    });

    it("is a surface and design-patch token, and the design manifest lists it", () => {
      expect(SURFACE_COLOR_KEYS).toContain("heading");
      expect(DESIGN_TOKEN_NAMES).toContain("heading");
      expect(describeRegistry().theme.tokenNames).toContain("heading");
    });

    it("all values match the var(--cms-color-*) pattern", () => {
      for (const [, value] of Object.entries(colorTokens)) {
        expect(value).toMatch(/^var\(--cms-color-[a-z0-9-]+\)$/);
      }
    });

    it("is frozen (immutable)", () => {
      expect(Object.isFrozen(colorTokens)).toBe(true);
    });
  });

  describe("lightColors", () => {
    it("matches UX contract default values exactly", () => {
      // Values from UX contract table
      expect(lightColors.bg).toBe("#ffffff");
      expect(lightColors.surface).toBe("#f9fafb");
      expect(lightColors.border).toBe("#e5e7eb");
      expect(lightColors.text).toBe("#111827");
      expect(lightColors.textMuted).toBe("#6b7280");
      expect(lightColors.accent).toBe("#2563eb");
      expect(lightColors.accentHover).toBe("#1d4ed8");
      expect(lightColors.accentContrast).toBe("#ffffff");
    });

    it("provides hex color values for all color token keys", () => {
      // The default palette: the second-accent tokens have no default value (nothing is emitted unless set).
      const colorKeys = Object.keys(lightColors);
      expect(colorKeys).toHaveLength(8);
      for (const key of colorKeys) {
        expect((lightColors as unknown as Record<string, string>)[key]).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });

    it("is frozen (immutable)", () => {
      expect(Object.isFrozen(lightColors)).toBe(true);
    });
  });

  describe("darkColors", () => {
    it("provides hex color values for all color token keys", () => {
      // The default palette: the second-accent tokens have no default value (nothing is emitted unless set).
      const colorKeys = Object.keys(lightColors);
      expect(colorKeys).toHaveLength(8);
      for (const key of colorKeys) {
        expect((darkColors as unknown as Record<string, string>)[key]).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });

    it("is frozen (immutable)", () => {
      expect(Object.isFrozen(darkColors)).toBe(true);
    });

    it("differs from light colors for key values", () => {
      expect(darkColors.bg).not.toBe(lightColors.bg);
      expect(darkColors.text).not.toBe(lightColors.text);
      expect(darkColors.accent).not.toBe(lightColors.accent);
    });
  });

  describe("spacingTokens", () => {
    it("uses 4px base unit scale", () => {
      expect(spacingTokens[0]).toBe("0px");
      expect(spacingTokens[1]).toBe("4px");
      expect(spacingTokens[2]).toBe("8px");
      expect(spacingTokens[3]).toBe("12px");
      expect(spacingTokens[4]).toBe("16px");
      expect(spacingTokens[5]).toBe("20px");
      expect(spacingTokens[8]).toBe("32px");
      expect(spacingTokens[10]).toBe("40px");
      expect(spacingTokens[12]).toBe("48px");
      expect(spacingTokens[16]).toBe("64px");
      expect(spacingTokens[20]).toBe("80px");
      expect(spacingTokens[24]).toBe("96px");
    });

    it("all values follow the 4px base formula (key * 4 = px)", () => {
      for (const [key, value] of Object.entries(spacingTokens)) {
        const multiplier = parseFloat(key);
        const expectedPx = multiplier * 4;
        expect(value).toBe(`${expectedPx}px`);
      }
    });

    it("is frozen (immutable)", () => {
      expect(Object.isFrozen(spacingTokens)).toBe(true);
    });
  });

  describe("typographyTokens", () => {
    it("includes fontFamily, fontSize, fontWeight, and lineHeight", () => {
      expect(typographyTokens.fontFamily).toBeDefined();
      expect(typographyTokens.fontSize).toBeDefined();
      expect(typographyTokens.fontWeight).toBeDefined();
      expect(typographyTokens.lineHeight).toBeDefined();
    });

    it("fontFamily.sans matches UX system font stack", () => {
      // UX contract: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
      expect(typographyTokens.fontFamily.sans).toContain("-apple-system");
      expect(typographyTokens.fontFamily.sans).toContain("BlinkMacSystemFont");
      expect(typographyTokens.fontFamily.sans).toContain("Segoe UI");
      expect(typographyTokens.fontFamily.sans).toContain("Roboto");
      expect(typographyTokens.fontFamily.sans).toContain("Helvetica Neue");
      expect(typographyTokens.fontFamily.sans).toContain("Arial");
      expect(typographyTokens.fontFamily.sans).toContain("sans-serif");
    });

    it("fontFamily includes sans, serif, and mono", () => {
      expect(typographyTokens.fontFamily.sans).toBeDefined();
      expect(typographyTokens.fontFamily.serif).toBeDefined();
      expect(typographyTokens.fontFamily.mono).toBeDefined();
    });

    it("fontSize includes standard scale", () => {
      const expectedKeys = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl"];
      for (const key of expectedKeys) {
        expect((typographyTokens.fontSize as unknown as Record<string, string>)[key]).toBeDefined();
      }
    });

    it("fontWeight includes standard weights", () => {
      const expectedKeys = [
        "thin",
        "extralight",
        "light",
        "normal",
        "medium",
        "semibold",
        "bold",
        "extrabold",
        "black",
      ];
      for (const key of expectedKeys) {
        expect((typographyTokens.fontWeight as unknown as Record<string, string>)[key]).toBeDefined();
      }
    });

    it("is deeply frozen (immutable)", () => {
      expect(Object.isFrozen(typographyTokens)).toBe(true);
      expect(Object.isFrozen(typographyTokens.fontFamily)).toBe(true);
      expect(Object.isFrozen(typographyTokens.fontSize)).toBe(true);
      expect(Object.isFrozen(typographyTokens.fontWeight)).toBe(true);
      expect(Object.isFrozen(typographyTokens.lineHeight)).toBe(true);
    });
  });

  describe("breakpointTokens", () => {
    it("includes sm, md, lg, xl", () => {
      expect(breakpointTokens.sm).toBeDefined();
      expect(breakpointTokens.md).toBeDefined();
      expect(breakpointTokens.lg).toBeDefined();
      expect(breakpointTokens.xl).toBeDefined();
    });

    it("values are in ascending order", () => {
      const values = [
        parseInt(breakpointTokens.sm),
        parseInt(breakpointTokens.md),
        parseInt(breakpointTokens.lg),
        parseInt(breakpointTokens.xl),
      ];
      for (let i = 1; i < values.length; i++) {
        expect(values[i]).toBeGreaterThan(values[i - 1]);
      }
    });

    it("is frozen (immutable)", () => {
      expect(Object.isFrozen(breakpointTokens)).toBe(true);
    });
  });

  describe("shadowTokens", () => {
    it("includes sm, DEFAULT, md, lg, xl, 2xl, none", () => {
      expect(shadowTokens.sm).toBeDefined();
      expect(shadowTokens.DEFAULT).toBeDefined();
      expect(shadowTokens.md).toBeDefined();
      expect(shadowTokens.lg).toBeDefined();
      expect(shadowTokens.xl).toBeDefined();
      expect(shadowTokens["2xl"]).toBeDefined();
      expect(shadowTokens.none).toBeDefined();
    });

    it("none is transparent (no visible shadow)", () => {
      expect(shadowTokens.none).toBe("0 0 #0000");
    });

    it("is frozen (immutable)", () => {
      expect(Object.isFrozen(shadowTokens)).toBe(true);
    });
  });

  describe("borderRadiusTokens", () => {
    it("includes none, sm, DEFAULT, md, lg, xl, 2xl, 3xl, full", () => {
      expect(borderRadiusTokens.none).toBeDefined();
      expect(borderRadiusTokens.sm).toBeDefined();
      expect(borderRadiusTokens.DEFAULT).toBeDefined();
      expect(borderRadiusTokens.md).toBeDefined();
      expect(borderRadiusTokens.lg).toBeDefined();
      expect(borderRadiusTokens.xl).toBeDefined();
      expect(borderRadiusTokens["2xl"]).toBeDefined();
      expect(borderRadiusTokens["3xl"]).toBeDefined();
      expect(borderRadiusTokens.full).toBeDefined();
    });

    it("none is 0px and full is 9999px", () => {
      expect(borderRadiusTokens.none).toBe("0px");
      expect(borderRadiusTokens.full).toBe("9999px");
    });

    it("is frozen (immutable)", () => {
      expect(Object.isFrozen(borderRadiusTokens)).toBe(true);
    });
  });

  describe("themeTokens (aggregated)", () => {
    it("includes all token categories", () => {
      expect(themeTokens.colors).toBe(colorTokens);
      expect(themeTokens.lightColors).toBe(lightColors);
      expect(themeTokens.darkColors).toBe(darkColors);
      expect(themeTokens.spacing).toBe(spacingTokens);
      expect(themeTokens.typography).toBe(typographyTokens);
      expect(themeTokens.breakpoints).toBe(breakpointTokens);
      expect(themeTokens.shadows).toBe(shadowTokens);
      expect(themeTokens.borderRadius).toBe(borderRadiusTokens);
    });

    it("is frozen (immutable)", () => {
      expect(Object.isFrozen(themeTokens)).toBe(true);
    });
  });
});

describe("createTailwindPreset", () => {
  it("returns a valid preset structure with theme.extend", () => {
    const preset = createTailwindPreset();
    expect(preset).toHaveProperty("theme");
    expect(preset.theme).toHaveProperty("extend");
    expect(preset.theme.extend).toHaveProperty("colors");
    expect(preset.theme.extend).toHaveProperty("spacing");
    expect(preset.theme.extend).toHaveProperty("fontFamily");
    expect(preset.theme.extend).toHaveProperty("fontSize");
    expect(preset.theme.extend).toHaveProperty("fontWeight");
    expect(preset.theme.extend).toHaveProperty("lineHeight");
    expect(preset.theme.extend).toHaveProperty("screens");
    expect(preset.theme.extend).toHaveProperty("boxShadow");
    expect(preset.theme.extend).toHaveProperty("borderRadius");
  });

  // Structural validation that preset matches Tailwind CSS 4 expectations.
  // Full integration testing with a real Tailwind build is deferred to post-alpha.
  // This validates the shape and key structure without adding tailwindcss as a devDependency.
  it("produces a structure compatible with Tailwind CSS 4 theme.extend keys", () => {
    const preset = createTailwindPreset();
    const extend = preset.theme.extend;

    // Tailwind CSS 4 expects these exact keys under theme.extend
    const expectedExtendKeys = [
      "colors",
      "spacing",
      "fontFamily",
      "fontSize",
      "fontWeight",
      "lineHeight",
      "screens",
      "boxShadow",
      "borderRadius",
    ];
    expect(Object.keys(extend).sort()).toEqual(expectedExtendKeys.sort());

    // colors: must be Record<string, string> with CSS var references
    expect(typeof extend.colors).toBe("object");
    for (const [, value] of Object.entries(extend.colors)) {
      expect(typeof value).toBe("string");
      expect(value).toMatch(/^var\(--cms-color-/);
    }

    // spacing: must be Record<string, string> with px values
    expect(typeof extend.spacing).toBe("object");
    expect(Object.keys(extend.spacing).length).toBeGreaterThan(0);
    for (const [, value] of Object.entries(extend.spacing)) {
      expect(value).toMatch(/^\d+px$/);
    }

    // fontFamily: must be Record<string, string> (comma-separated font list)
    expect(typeof extend.fontFamily).toBe("object");
    expect(extend.fontFamily["sans"]).toContain(",");

    // fontSize: must be Record<string, string> with rem values
    expect(typeof extend.fontSize).toBe("object");
    for (const [, value] of Object.entries(extend.fontSize)) {
      expect(value).toMatch(/rem$/);
    }

    // fontWeight: must be Record<string, string> with numeric string values
    expect(typeof extend.fontWeight).toBe("object");
    for (const [, value] of Object.entries(extend.fontWeight)) {
      expect(value).toMatch(/^\d+$/);
    }

    // lineHeight: must be Record<string, string> with numeric values
    expect(typeof extend.lineHeight).toBe("object");
    for (const [, value] of Object.entries(extend.lineHeight)) {
      expect(parseFloat(value)).toBeGreaterThan(0);
    }

    // screens: must be Record<string, string> with px values
    expect(typeof extend.screens).toBe("object");
    for (const [, value] of Object.entries(extend.screens)) {
      expect(value).toMatch(/^\d+px$/);
    }

    // boxShadow: must be Record<string, string>
    expect(typeof extend.boxShadow).toBe("object");
    expect(Object.keys(extend.boxShadow).length).toBeGreaterThan(0);

    // borderRadius: must be Record<string, string>
    expect(typeof extend.borderRadius).toBe("object");
    expect(Object.keys(extend.borderRadius).length).toBeGreaterThan(0);
  });

  it("maps color tokens with kebab-case keys", () => {
    const preset = createTailwindPreset();
    expect(preset.theme.extend.colors["bg"]).toBe("var(--cms-color-bg)");
    expect(preset.theme.extend.colors["surface"]).toBe("var(--cms-color-surface)");
    expect(preset.theme.extend.colors["text-muted"]).toBe("var(--cms-color-text-muted)");
    expect(preset.theme.extend.colors["accent-hover"]).toBe("var(--cms-color-accent-hover)");
    expect(preset.theme.extend.colors["accent-contrast"]).toBe("var(--cms-color-accent-contrast)");
  });

  it("maps spacing tokens", () => {
    const preset = createTailwindPreset();
    expect(preset.theme.extend.spacing["1"]).toBe("4px");
    expect(preset.theme.extend.spacing["4"]).toBe("16px");
    expect(preset.theme.extend.spacing["8"]).toBe("32px");
  });

  it("maps typography tokens", () => {
    const preset = createTailwindPreset();
    expect(preset.theme.extend.fontFamily["sans"]).toContain("-apple-system");
    expect(preset.theme.extend.fontSize["base"]).toBe("1rem");
    expect(preset.theme.extend.fontWeight["bold"]).toBe("700");
    expect(preset.theme.extend.lineHeight["normal"]).toBe("1.5");
  });

  it("maps breakpoint tokens to screens", () => {
    const preset = createTailwindPreset();
    expect(preset.theme.extend.screens["sm"]).toBe("640px");
    expect(preset.theme.extend.screens["md"]).toBe("768px");
    expect(preset.theme.extend.screens["lg"]).toBe("1024px");
    expect(preset.theme.extend.screens["xl"]).toBe("1280px");
  });

  it("maps shadow tokens to boxShadow", () => {
    const preset = createTailwindPreset();
    expect(preset.theme.extend.boxShadow["none"]).toBe("0 0 #0000");
    expect(preset.theme.extend.boxShadow["sm"]).toContain("rgb(0 0 0");
  });

  it("maps borderRadius tokens", () => {
    const preset = createTailwindPreset();
    expect(preset.theme.extend.borderRadius["none"]).toBe("0px");
    expect(preset.theme.extend.borderRadius["full"]).toBe("9999px");
    expect(preset.theme.extend.borderRadius["lg"]).toBe("0.5rem");
  });

  it("returns frozen (immutable) preset", () => {
    const preset = createTailwindPreset();
    expect(Object.isFrozen(preset)).toBe(true);
    expect(Object.isFrozen(preset.theme)).toBe(true);
    expect(Object.isFrozen(preset.theme.extend)).toBe(true);
    expect(Object.isFrozen(preset.theme.extend.colors)).toBe(true);
    expect(Object.isFrozen(preset.theme.extend.spacing)).toBe(true);
  });

  it("accepts custom token set", () => {
    const customTokens: ThemeTokens = {
      ...themeTokens,
      breakpoints: Object.freeze({
        sm: "500px",
        md: "700px",
        lg: "900px",
        xl: "1100px",
      }),
    };
    const preset = createTailwindPreset(customTokens);
    expect(preset.theme.extend.screens["sm"]).toBe("500px");
    expect(preset.theme.extend.screens["xl"]).toBe("1100px");
  });
});

describe("Theme Entry Boundary", () => {
  // Reject ALL bare specifier imports (external packages) and node: builtins,
  // not just a hard-coded list of known packages.
  it("has no external package imports", async () => {
    const { readFile } = await import("node:fs/promises");
    const { resolve } = await import("node:path");

    const themeFiles = [
      resolve(process.cwd(), "src/theme/index.ts"),
      resolve(process.cwd(), "src/theme/tokens.ts"),
      resolve(process.cwd(), "src/theme/tailwind-preset.ts"),
    ];

    // Match import/export from statements
    const importFromPattern = /^(?:import|export)\s+.*from\s+["']([^"']+)["']/gm;
    // Match side-effect imports: import "pkg"
    const sideEffectPattern = /^import\s+["']([^"']+)["']/gm;

    for (const filePath of themeFiles) {
      const content = await readFile(filePath, "utf8");

      const allSpecifiers: string[] = [];

      // Collect specifiers from import/export...from statements
      let match: RegExpExecArray | null;
      const fromRegex = new RegExp(importFromPattern.source, "gm");
      while ((match = fromRegex.exec(content)) !== null) {
        allSpecifiers.push(match[1]);
      }

      // Collect side-effect import specifiers
      const sideRegex = new RegExp(sideEffectPattern.source, "gm");
      while ((match = sideRegex.exec(content)) !== null) {
        allSpecifiers.push(match[1]);
      }

      for (const specifier of allSpecifiers) {
        // Relative imports are allowed
        if (specifier.startsWith("./") || specifier.startsWith("../")) {
          continue;
        }
        // Everything else is a bare specifier (external package) or node: builtin — forbidden
        throw new Error(
          `${filePath} has forbidden import: "${specifier}". ` +
            `Theme entry must only use relative imports (no external packages or node: builtins).`,
        );
      }
    }
  });

  // Cross-entry boundary: theme must not import from other SDK entries
  it("does not import from other SDK entry points", async () => {
    const { readFile } = await import("node:fs/promises");
    const { resolve } = await import("node:path");

    const themeFiles = [
      resolve(process.cwd(), "src/theme/index.ts"),
      resolve(process.cwd(), "src/theme/tokens.ts"),
      resolve(process.cwd(), "src/theme/tailwind-preset.ts"),
    ];

    const forbiddenPaths = [
      /from\s+["']\.\.\/react\//,
      /from\s+["']\.\.\/server\//,
      /from\s+["']\.\.\/firebase\//,
      /from\s+["']\.\.\/core\//,
      /from\s+["']\.\.\/client\//,
      /from\s+["']\.\.\/ui\//,
    ];

    for (const filePath of themeFiles) {
      const content = await readFile(filePath, "utf8");
      for (const pattern of forbiddenPaths) {
        expect(content).not.toMatch(pattern);
      }
    }
  });
});
