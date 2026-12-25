/**
 * Theme entry point — @botanarede/sdk/theme
 *
 * Exports framework-neutral design tokens and a Tailwind CSS 4 adapter.
 * This entry has zero runtime dependencies and produces no CSS output at import time.
 * It does not import from /react, /react/components, or root.
 */
export {
  colorTokens,
  lightColors,
  darkColors,
  spacingTokens,
  typographyTokens,
  breakpointTokens,
  shadowTokens,
  borderRadiusTokens,
  themeTokens,
} from "./tokens.js";

export type {
  ColorTokens,
  ColorValues,
  SpacingTokens,
  FontFamilyTokens,
  FontSizeTokens,
  FontWeightTokens,
  LineHeightTokens,
  TypographyTokens,
  BreakpointTokens,
  ShadowTokens,
  BorderRadiusTokens,
  ThemeTokens,
} from "./tokens.js";

export { createTailwindPreset } from "./tailwind-preset.js";

export type { TailwindPreset } from "./tailwind-preset.js";
