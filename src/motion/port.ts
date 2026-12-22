import type { MotionPreset, MotionScale, RevealValue } from "./scale.js";

/**
 * Turns a preset and the token scale into a style string. The default adapter writes CSS variables and rules; a host
 * (or a Tailwind setup) can supply its own adapter and pass it to `motionCss`, `revealCss` and `pageTransitionCss`.
 */
export interface MotionStylePort {
  /** The style text for `preset`; the empty string when the preset switches nothing on. */
  css(preset: MotionPreset | undefined, scale?: MotionScale): string;
  /** The style text that reveals `[data-cms-reveal]` sections for each value used; the empty string for no value. */
  reveal(values: readonly RevealValue[]): string;
  /** The style text that turns on the cross-document page transition. */
  pageTransition(): string;
}
