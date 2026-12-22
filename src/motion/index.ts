/**
 * Motion entry point — `@botanarede/sdk/motion`.
 *
 * Framework-free motion tokens: the scale, the `MotionStylePort` and its default CSS-variables adapter. The render
 * engine embeds `motionCss(site.theme.motion)`; React components only consume the resulting CSS, so a future
 * `/vue` or `/angular` adapter needs nothing from this entry. It imports only the root entry (types) and itself.
 */
import { cssVariablesMotionStyle } from "./css-variables-adapter.js";
import type { MotionStylePort } from "./port.js";
import type { MotionPreset, RevealValue } from "./scale.js";

export { MOTION_SCALE } from "./scale.js";
export type { MotionPreset, MotionScale, RevealValue } from "./scale.js";
export type { MotionStylePort } from "./port.js";
export { cssVariablesMotionStyle } from "./css-variables-adapter.js";

/** The CSS a preset switches on; the empty string for `none` and for an absent preset. */
export function motionCss(preset: MotionPreset | undefined, port: MotionStylePort = cssVariablesMotionStyle): string {
  return port.css(preset);
}

/**
 * The CSS that reveals `[data-cms-reveal]` sections for each value in use (`fade`, `rise`); empty for no value. Every
 * rule sits inside `@supports (animation-timeline: view())` and `prefers-reduced-motion: no-preference`, so content is
 * visible at rest everywhere else. The caller embeds it only when the theme's motion is `standard`.
 */
export function revealCss(values: readonly RevealValue[], port: MotionStylePort = cssVariablesMotionStyle): string {
  return port.reveal(values);
}

/** The CSS that crossfades same-origin page loads (`@view-transition`), under `prefers-reduced-motion: no-preference`. */
export function pageTransitionCss(port: MotionStylePort = cssVariablesMotionStyle): string {
  return port.pageTransition();
}
