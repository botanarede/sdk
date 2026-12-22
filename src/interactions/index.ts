/**
 * Interactions entry point — `@botanarede/sdk/interactions`.
 *
 * Framework-free interaction utilities: native dialog modal helpers, focus management, the autoplay controller and
 * the slide transition port.
 * This entry imports only DOM types — no framework and no `node:` built-in — so a future
 * `/vue` or `/angular` adapter is a thin layer over this same core.
 */

export { nativeDialogModalPort, openModal, closeModal } from "./modal.js";

export type { ModalOptions, ModalHandle, ModalPort } from "./modal.js";

export { moveFocusTo } from "./focus.js";

export { createAutoplayController, intervalScheduler, matchMediaReducedMotion } from "./autoplay.js";

export type {
  AutoplayController,
  AutoplayHold,
  AutoplayOptions,
  AutoplayScheduler,
  AutoplayState,
  ReducedMotionPort,
} from "./autoplay.js";

export {
  cssTransitionAdapter,
  createViewTransitionAdapter,
  selectSlideTransition,
  viewTransitionAdapter,
  SLIDE_VIEW_TRANSITION_NAME,
} from "./slide-transition.js";

export type { SlideTransitionKind, SlideTransitionPort, SlideTransitionRequest } from "./slide-transition.js";
