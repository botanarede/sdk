/**
 * The default `MotionStylePort` adapter: the scale as CSS variables, then plain CSS rules that read them. Every rule is
 * keyed on `data-cms-motion="standard"` on `<html>` and animates only `transform` and `opacity` (plus colour,
 * background and shadow on hover). Reduced motion zeroes the duration variables, so every rule that reads
 * them stops animating with one media query.
 *
 * shortcut: `::backdrop` reads the duration variables from its dialog (browsers that predate that inheritance keep the
 * backdrop static, which is the safe side); upgrade only if a target browser needs the backdrop animated.
 */
import { MOTION_SCALE, type MotionScale, type RevealValue } from "./scale.js";
import type { MotionStylePort } from "./port.js";

const ROOT = 'html[data-cms-motion="standard"]';
const duration = (name: keyof MotionScale["duration"]): string => `var(--cms-motion-duration-${name})`;
const ease = (name: keyof MotionScale["easing"]): string => `var(--cms-motion-ease-${name})`;

/** The properties of one discrete-capable transition: the listed ones, then `overlay` and `display` (top layer). */
function discrete(properties: readonly string[], timing: string): string {
  const behaviors = [...properties.map(() => "normal"), "allow-discrete", "allow-discrete"].join(",");
  return `transition-property:${[...properties, "overlay", "display"].join(",")};transition-duration:${duration("base")};transition-timing-function:${timing};transition-behavior:${behaviors}`;
}

function variables(scale: MotionScale, zero: boolean): string {
  const time = (value: string) => (zero ? "0ms" : value);
  return (
    `--cms-motion-duration-fast:${time(scale.duration.fast)};` +
    `--cms-motion-duration-base:${time(scale.duration.base)};` +
    `--cms-motion-duration-slow:${time(scale.duration.slow)}`
  );
}

function tokens(scale: MotionScale): string {
  return (
    `:root{${variables(scale, false)};` +
    `--cms-motion-ease-standard:${scale.easing.standard};` +
    `--cms-motion-ease-enter:${scale.easing.enter};` +
    `--cms-motion-ease-exit:${scale.easing.exit};` +
    `--cms-focus-ring:${scale.focusRing}}`
  );
}

const FOCUS =
  // `:where` keeps this at the specificity of the pseudo-class alone, so a component's own focus rule still wins.
  `:where(${ROOT}) :where(a,button,[role="tab"],[role="button"],summary):focus-visible{outline:var(--cms-focus-ring);outline-offset:2px}`;

const HOVER_PRESS =
  `${ROOT} a,${ROOT} button,${ROOT} [data-section-id] article{transition-property:color,background-color,border-color,box-shadow,transform;transition-duration:${duration("fast")};transition-timing-function:${ease("standard")}}` +
  `${ROOT} button:active:not(:disabled),${ROOT} [data-section-id] article:has(a):active{transform:scale(0.98)}`;

// The menu sheet slides in from the end edge; its `::backdrop` and every other dialog fade (the latter also scale).
// `@starting-style` gives the entry its from-state; the discrete `overlay` and `display` transitions let the exit play
// where the element stays in the document. Without them a browser opens and closes instantly.
const SHEET =
  `${ROOT} dialog.site-sheet{transform:translateX(100%);${discrete(["transform"], ease("exit"))}}` +
  `${ROOT} dialog.site-sheet[open]{transform:translateX(0);transition-timing-function:${ease("enter")}}` +
  `@starting-style{${ROOT} dialog.site-sheet[open]{transform:translateX(100%)}}`;

const BACKDROP =
  `${ROOT} dialog::backdrop{opacity:0;${discrete(["opacity"], ease("standard"))}}` +
  `${ROOT} dialog[open]::backdrop{opacity:1}` +
  `@starting-style{${ROOT} dialog[open]::backdrop{opacity:0}}`;

const OTHER_DIALOGS =
  `${ROOT} dialog:not(.site-sheet){opacity:0;transform:scale(0.98);${discrete(["opacity", "transform"], ease("exit"))}}` +
  `${ROOT} dialog:not(.site-sheet)[open]{opacity:1;transform:scale(1);transition-timing-function:${ease("enter")}}` +
  `@starting-style{${ROOT} dialog:not(.site-sheet)[open]{opacity:0;transform:scale(0.98)}}`;

// The answer region of the FAQ accordion: the markup is unchanged, `hidden` is removed on open.
const ACCORDION =
  `${ROOT} [role="region"][aria-labelledby]:not([hidden]){opacity:1;transform:none;transition-property:opacity,transform;transition-duration:${duration("fast")};transition-timing-function:${ease("enter")}}` +
  `@starting-style{${ROOT} [role="region"][aria-labelledby]:not([hidden]){opacity:0;transform:translateY(-0.25rem)}}`;

// A tab panel is a new element when the tab changes, so its start state is the fade-in.
const TAB_PANELS =
  `${ROOT} [role="tabpanel"]{opacity:1;transition-property:opacity;transition-duration:${duration("fast")};transition-timing-function:${ease("enter")}}` +
  `@starting-style{${ROOT} [role="tabpanel"]{opacity:0}}`;

// The toast's own enter keyframes (opacity and a short rise) take the scale's duration and easing.
const TOAST = `${ROOT} .cms-toast{animation-duration:${duration("base")};animation-timing-function:${ease("enter")}}`;

const REDUCED = (scale: MotionScale): string =>
  `@media (prefers-reduced-motion:reduce){:root{${variables(scale, true)}}}`;

// A revealed section is visible at rest. The reveal's `opacity:0` sits only in the `from` keyframes below, inside
// `@media (prefers-reduced-motion:no-preference)` and `@supports (animation-timeline:view())`: a browser without view
// timelines, a visitor with reduced motion and a script-less page never see it. `backwards` fill applies the `from`
// state only before the entry range starts, so nothing is held (no stacking context, no transform) once the section
// is in view. Print media switches the animation off.
const REVEAL_FROM: Readonly<Record<RevealValue, string>> = {
  fade: "opacity:0",
  rise: "opacity:0;transform:translateY(1rem)",
};

function revealRules(value: RevealValue): string {
  return (
    `@keyframes cms-reveal-${value}{from{${REVEAL_FROM[value]}}}` +
    `${ROOT} [data-cms-reveal="${value}"]{animation-name:cms-reveal-${value};animation-duration:auto;animation-fill-mode:backwards;animation-timing-function:${ease("enter")};animation-timeline:view();animation-range:entry 0% entry 60%}`
  );
}

const REVEAL_ORDER: readonly RevealValue[] = ["fade", "rise"];

/** The cross-document page transition: a short crossfade over the scale's `base` duration. */
const PAGE_TRANSITION = `@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}::view-transition-group(root){animation-duration:${duration("base")}}}`;

/** Writes the scale as CSS variables and the rules that read them. */
export const cssVariablesMotionStyle: MotionStylePort = {
  reveal(values) {
    const used = REVEAL_ORDER.filter((value) => values.includes(value));
    if (used.length === 0) return "";
    return (
      `@media (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()){${used.map(revealRules).join("")}` +
      `@media print{${ROOT} [data-cms-reveal]{animation:none}}}}`
    );
  },
  pageTransition() {
    return PAGE_TRANSITION;
  },
  css(preset, scale = MOTION_SCALE) {
    if (preset !== "standard") return "";
    return (
      tokens(scale) +
      FOCUS +
      HOVER_PRESS +
      SHEET +
      BACKDROP +
      OTHER_DIALOGS +
      ACCORDION +
      TAB_PANELS +
      TOAST +
      REDUCED(scale)
    );
  },
};
