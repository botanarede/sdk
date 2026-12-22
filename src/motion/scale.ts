/**
 * The motion token scale: framework-free data, the single source of the durations, easings and focus ring that every
 * adapter renders. Values are code constants; a document only picks a preset (`site.theme.motion`).
 */
import type { RevealName, Theme } from "../core/index.js";

/** `none` (and an absent key) emits nothing; `standard` switches on the SDK's short transitions and focus ring. */
export type MotionPreset = NonNullable<Theme["motion"]>;

export const MOTION_SCALE = {
  duration: { fast: "120ms", base: "200ms", slow: "320ms" },
  easing: { standard: "cubic-bezier(0.2,0,0,1)", enter: "cubic-bezier(0,0,0,1)", exit: "cubic-bezier(0.3,0,1,1)" },
  focusRing: "2px solid var(--cms-color-accent)",
} as const;

export type MotionScale = typeof MOTION_SCALE;

/** The section reveals that animate; `none` is not one of them. */
export type RevealValue = Exclude<RevealName, "none">;
