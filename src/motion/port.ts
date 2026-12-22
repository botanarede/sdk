import type { MotionPreset, MotionScale } from "./scale.js";

/**
 * Turns a preset and the token scale into a style string. The default adapter writes CSS variables and rules; a host
 * (or a Tailwind setup) can supply its own adapter and pass it to `motionCss`.
 */
export interface MotionStylePort {
  /** The style text for `preset`; the empty string when the preset switches nothing on. */
  css(preset: MotionPreset | undefined, scale?: MotionScale): string;
}
