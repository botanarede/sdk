/**
 * Tailwind CSS 4 preset adapter for @botanarede/sdk theme tokens.
 *
 * Transforms the SDK's design tokens into a Tailwind CSS configuration preset.
 * This function produces no CSS output and has zero runtime dependencies.
 *
 * ## Tailwind CSS 4 Usage
 *
 * In Tailwind CSS 4, use the `\@config` directive in your CSS entry to load
 * this preset:
 *
 * ```
 * \@config "./tailwind.config.ts";
 * \@tailwind base;
 * \@tailwind components;
 * \@tailwind utilities;
 * ```
 *
 * Then in tailwind.config.ts:
 *
 * ```ts
 * import { createTailwindPreset } from "\@botanarede/sdk/theme";
 *
 * export default {
 *   presets: [createTailwindPreset()],
 *   content: ["./src/**\/*.{ts,tsx}"],
 * };
 * ```
 *
 * The preset extends `theme.extend` with colors, spacing, fontFamily,
 * fontSize, fontWeight, lineHeight, screens, boxShadow, and borderRadius —
 * all derived from the SDK's design tokens.
 */

import type { ThemeTokens } from "./tokens.js";
import { themeTokens } from "./tokens.js";

/**
 * Tailwind CSS preset structure returned by `createTailwindPreset()`.
 * Compatible with Tailwind CSS 4+ configuration object format.
 *
 * The shape matches what Tailwind CSS 4 expects under `theme.extend`:
 * - `colors` — CSS custom property references for theming
 * - `spacing` — 4px base unit scale
 * - `fontFamily` — system font stacks
 * - `fontSize` — typographic scale
 * - `fontWeight` — standard weight values
 * - `lineHeight` — line height scale
 * - `screens` — responsive breakpoints
 * - `boxShadow` — elevation levels
 * - `borderRadius` — corner radius scale
 */
export interface TailwindPreset {
  readonly theme: {
    readonly extend: {
      readonly colors: Record<string, string>;
      readonly spacing: Record<string, string>;
      readonly fontFamily: Record<string, string>;
      readonly fontSize: Record<string, string>;
      readonly fontWeight: Record<string, string>;
      readonly lineHeight: Record<string, string>;
      readonly screens: Record<string, string>;
      readonly boxShadow: Record<string, string>;
      readonly borderRadius: Record<string, string>;
    };
  };
}

/**
 * Creates a Tailwind CSS 4 configuration preset from the SDK's design tokens.
 *
 * The returned object is suitable for use as a Tailwind preset via the
 * `@config` directive (Tailwind CSS 4):
 *
 * ```ts
 * // tailwind.config.ts
 * import { createTailwindPreset } from "@botanarede/sdk/theme";
 *
 * export default {
 *   presets: [createTailwindPreset()],
 *   content: ["./src/**\/*.{ts,tsx}"],
 * };
 * ```
 *
 * Colors map to CSS custom property references so that light/dark mode
 * switching works via `prefers-color-scheme` or a `.dark` class toggle
 * on `:root`, without requiring JavaScript.
 *
 * @param tokens - Optional custom token set. Defaults to the SDK's built-in tokens.
 * @returns A frozen Tailwind CSS 4+ compatible preset object.
 *
 * @remarks
 * Supported Tailwind CSS version: 4.0 and above.
 * The preset uses the `theme.extend` pattern to avoid overriding consumer customizations.
 *
 * @since 0.1.0
 */
export function createTailwindPreset(tokens: ThemeTokens = themeTokens): TailwindPreset {
  const colors: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.colors)) {
    // Convert camelCase to kebab-case for Tailwind utility names
    const kebabKey = key.replace(/([A-Z])/g, "-$1").toLowerCase();
    colors[kebabKey] = value;
  }

  const spacing: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.spacing)) {
    spacing[key] = value;
  }

  const fontFamily: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.typography.fontFamily)) {
    fontFamily[key] = value;
  }

  const fontSize: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.typography.fontSize)) {
    fontSize[key] = value;
  }

  const fontWeight: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.typography.fontWeight)) {
    fontWeight[key] = value;
  }

  const lineHeight: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.typography.lineHeight)) {
    lineHeight[key] = value;
  }

  const screens: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.breakpoints)) {
    screens[key] = value;
  }

  const boxShadow: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.shadows)) {
    boxShadow[key] = value;
  }

  const borderRadius: Record<string, string> = {};
  for (const [key, value] of Object.entries(tokens.borderRadius)) {
    borderRadius[key] = value;
  }

  return Object.freeze({
    theme: Object.freeze({
      extend: Object.freeze({
        colors: Object.freeze(colors),
        spacing: Object.freeze(spacing),
        fontFamily: Object.freeze(fontFamily),
        fontSize: Object.freeze(fontSize),
        fontWeight: Object.freeze(fontWeight),
        lineHeight: Object.freeze(lineHeight),
        screens: Object.freeze(screens),
        boxShadow: Object.freeze(boxShadow),
        borderRadius: Object.freeze(borderRadius),
      }),
    }),
  });
}
