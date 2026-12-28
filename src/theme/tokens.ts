/**
 * Design tokens for @botanarede/sdk theme system.
 *
 * All tokens are framework-neutral plain JavaScript objects.
 * Colors use CSS custom properties so that light/dark mode
 * switching requires no JavaScript runtime toggle — a simple
 * `prefers-color-scheme` media query or `.dark` class swap on
 * `:root` is sufficient.
 *
 * Spacing uses a consistent 4px base unit scale.
 *
 * Token names follow the UX component contract (2026-07-20).
 */

// ─── Color Tokens ───────────────────────────────────────────────────────────

/**
 * Color token values reference CSS custom properties that resolve
 * differently under light and dark modes without JavaScript.
 *
 * To use: define the custom properties in your CSS root:
 * ```css
 * :root {
 *   --cms-color-bg: #ffffff;
 *   --cms-color-surface: #f9fafb;
 *   --cms-color-border: #e5e7eb;
 *   --cms-color-text: #111827;
 *   --cms-color-text-muted: #6b7280;
 *   --cms-color-accent: #2563eb;
 *   --cms-color-accent-hover: #1d4ed8;
 *   --cms-color-accent-contrast: #ffffff;
 * }
 * .dark {
 *   --cms-color-bg: #0f172a;
 *   --cms-color-surface: #1e293b;
 *   --cms-color-border: #334155;
 *   --cms-color-text: #f8fafc;
 *   --cms-color-text-muted: #94a3b8;
 *   --cms-color-accent: #60a5fa;
 *   --cms-color-accent-hover: #93c5fd;
 *   --cms-color-accent-contrast: #1e1e2e;
 * }
 * ```
 */
export interface ColorTokens {
  readonly bg: string;
  readonly surface: string;
  readonly border: string;
  readonly text: string;
  readonly textMuted: string;
  readonly accent: string;
  readonly accentHover: string;
  readonly accentContrast: string;
  /**
   * Second accent. Optional keys, so a `ColorTokens` value written before they existed stays valid; the SDK's own
   * `colorTokens` always has them. The render engine emits them only when the site sets `colors.accent2`.
   */
  readonly accent2?: string;
  readonly accent2Hover?: string;
  readonly accent2Contrast?: string;
  /** Colour of the current page's menu link. Optional like the second accent: the engine emits it only when `colors.navActive` is set. */
  readonly navActive?: string;
  /** Section heading colour. Optional like `navActive`: the engine emits it only when `colors.heading` is set. */
  readonly heading?: string;
  /** Form field error colour. Optional: the engine emits it only when `colors.danger` is set; the form has its own default. */
  readonly danger?: string;
}

/**
 * Color mode values — the concrete hex colors for each mode.
 * Matches the shape of ColorTokens (same keys).
 */
export interface ColorValues {
  readonly bg: string;
  readonly surface: string;
  readonly border: string;
  readonly text: string;
  readonly textMuted: string;
  readonly accent: string;
  readonly accentHover: string;
  readonly accentContrast: string;
}

export const colorTokens: Required<ColorTokens> = Object.freeze({
  bg: "var(--cms-color-bg)",
  surface: "var(--cms-color-surface)",
  border: "var(--cms-color-border)",
  text: "var(--cms-color-text)",
  textMuted: "var(--cms-color-text-muted)",
  accent: "var(--cms-color-accent)",
  accentHover: "var(--cms-color-accent-hover)",
  accentContrast: "var(--cms-color-accent-contrast)",
  accent2: "var(--cms-color-accent-2)",
  accent2Hover: "var(--cms-color-accent-2-hover)",
  accent2Contrast: "var(--cms-color-accent-2-contrast)",
  navActive: "var(--cms-color-nav-active)",
  heading: "var(--cms-color-heading)",
  danger: "var(--cms-color-danger)",
});

/** Default light mode values — matches the UX contract defaults. */
export const lightColors: ColorValues = Object.freeze({
  bg: "#ffffff",
  surface: "#f9fafb",
  border: "#e5e7eb",
  text: "#111827",
  textMuted: "#6b7280",
  accent: "#2563eb",
  accentHover: "#1d4ed8",
  accentContrast: "#ffffff",
});

/** Default dark mode values for all color custom properties. */
export const darkColors: ColorValues = Object.freeze({
  bg: "#0f172a",
  surface: "#1e293b",
  border: "#334155",
  text: "#f8fafc",
  textMuted: "#94a3b8",
  accent: "#60a5fa",
  accentHover: "#93c5fd",
  accentContrast: "#1e1e2e",
});

// ─── Spacing Tokens ─────────────────────────────────────────────────────────

/**
 * Spacing scale based on 4px base unit.
 * Key = multiplier, value = CSS value.
 *
 * Example: spacing[4] = "16px" (4 × 4px).
 */
export interface SpacingTokens {
  readonly 0: string;
  readonly 0.5: string;
  readonly 1: string;
  readonly 1.5: string;
  readonly 2: string;
  readonly 2.5: string;
  readonly 3: string;
  readonly 3.5: string;
  readonly 4: string;
  readonly 5: string;
  readonly 6: string;
  readonly 7: string;
  readonly 8: string;
  readonly 9: string;
  readonly 10: string;
  readonly 11: string;
  readonly 12: string;
  readonly 14: string;
  readonly 16: string;
  readonly 20: string;
  readonly 24: string;
  readonly 28: string;
  readonly 32: string;
  readonly 36: string;
  readonly 40: string;
  readonly 44: string;
  readonly 48: string;
  readonly 52: string;
  readonly 56: string;
  readonly 60: string;
  readonly 64: string;
  readonly 72: string;
  readonly 80: string;
  readonly 96: string;
}

export const spacingTokens: SpacingTokens = Object.freeze({
  0: "0px",
  0.5: "2px",
  1: "4px",
  1.5: "6px",
  2: "8px",
  2.5: "10px",
  3: "12px",
  3.5: "14px",
  4: "16px",
  5: "20px",
  6: "24px",
  7: "28px",
  8: "32px",
  9: "36px",
  10: "40px",
  11: "44px",
  12: "48px",
  14: "56px",
  16: "64px",
  20: "80px",
  24: "96px",
  28: "112px",
  32: "128px",
  36: "144px",
  40: "160px",
  44: "176px",
  48: "192px",
  52: "208px",
  56: "224px",
  60: "240px",
  64: "256px",
  72: "288px",
  80: "320px",
  96: "384px",
});

// ─── Typography Tokens ──────────────────────────────────────────────────────

export interface FontFamilyTokens {
  readonly sans: string;
  readonly serif: string;
  readonly mono: string;
}

export interface FontSizeTokens {
  readonly xs: string;
  readonly sm: string;
  readonly base: string;
  readonly lg: string;
  readonly xl: string;
  readonly "2xl": string;
  readonly "3xl": string;
  readonly "4xl": string;
  readonly "5xl": string;
  readonly "6xl": string;
}

export interface FontWeightTokens {
  readonly thin: string;
  readonly extralight: string;
  readonly light: string;
  readonly normal: string;
  readonly medium: string;
  readonly semibold: string;
  readonly bold: string;
  readonly extrabold: string;
  readonly black: string;
}

export interface LineHeightTokens {
  readonly none: string;
  readonly tight: string;
  readonly snug: string;
  readonly normal: string;
  readonly relaxed: string;
  readonly loose: string;
}

export interface TypographyTokens {
  readonly fontFamily: FontFamilyTokens;
  readonly fontSize: FontSizeTokens;
  readonly fontWeight: FontWeightTokens;
  readonly lineHeight: LineHeightTokens;
}

export const typographyTokens: TypographyTokens = Object.freeze({
  fontFamily: Object.freeze({
    sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    serif: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  }),
  fontSize: Object.freeze({
    xs: "0.75rem",
    sm: "0.875rem",
    base: "1rem",
    lg: "1.125rem",
    xl: "1.25rem",
    "2xl": "1.5rem",
    "3xl": "1.875rem",
    "4xl": "2.25rem",
    "5xl": "3rem",
    "6xl": "3.75rem",
  }),
  fontWeight: Object.freeze({
    thin: "100",
    extralight: "200",
    light: "300",
    normal: "400",
    medium: "500",
    semibold: "600",
    bold: "700",
    extrabold: "800",
    black: "900",
  }),
  lineHeight: Object.freeze({
    none: "1",
    tight: "1.25",
    snug: "1.375",
    normal: "1.5",
    relaxed: "1.625",
    loose: "2",
  }),
});

// ─── Breakpoint Tokens ──────────────────────────────────────────────────────

export interface BreakpointTokens {
  readonly sm: string;
  readonly md: string;
  readonly lg: string;
  readonly xl: string;
}

export const breakpointTokens: BreakpointTokens = Object.freeze({
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
});

// ─── Shadow Tokens ──────────────────────────────────────────────────────────

export interface ShadowTokens {
  readonly sm: string;
  readonly DEFAULT: string;
  readonly md: string;
  readonly lg: string;
  readonly xl: string;
  readonly "2xl": string;
  readonly none: string;
}

export const shadowTokens: ShadowTokens = Object.freeze({
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
  DEFAULT: "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)",
  md: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
  lg: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
  xl: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
  "2xl": "0 25px 50px -12px rgb(0 0 0 / 0.25)",
  none: "0 0 #0000",
});

// ─── Border Radius Tokens ───────────────────────────────────────────────────

export interface BorderRadiusTokens {
  readonly none: string;
  readonly sm: string;
  readonly DEFAULT: string;
  readonly md: string;
  readonly lg: string;
  readonly xl: string;
  readonly "2xl": string;
  readonly "3xl": string;
  readonly full: string;
}

export const borderRadiusTokens: BorderRadiusTokens = Object.freeze({
  none: "0px",
  sm: "0.125rem",
  DEFAULT: "0.25rem",
  md: "0.375rem",
  lg: "0.5rem",
  xl: "0.75rem",
  "2xl": "1rem",
  "3xl": "1.5rem",
  full: "9999px",
});

// ─── Aggregated Tokens ──────────────────────────────────────────────────────

export interface ThemeTokens {
  readonly colors: ColorTokens;
  readonly lightColors: ColorValues;
  readonly darkColors: ColorValues;
  readonly spacing: SpacingTokens;
  readonly typography: TypographyTokens;
  readonly breakpoints: BreakpointTokens;
  readonly shadows: ShadowTokens;
  readonly borderRadius: BorderRadiusTokens;
}

export const themeTokens: ThemeTokens = Object.freeze({
  colors: colorTokens,
  lightColors,
  darkColors,
  spacing: spacingTokens,
  typography: typographyTokens,
  breakpoints: breakpointTokens,
  shadows: shadowTokens,
  borderRadius: borderRadiusTokens,
});
