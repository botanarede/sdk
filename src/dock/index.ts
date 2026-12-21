export { clampHeight, createDockStore, DOCK_DEFAULT_HEIGHT, DOCK_MAX_HEIGHT, DOCK_MIN_HEIGHT } from "./store.js";
export type { DockInitial, DockListener, DockState, DockStore } from "./store.js";
export { DOCK_KEYMAP, handleDockKey, isDockSeparatorEvent } from "./keymap.js";
export type { DockKeyEventLike } from "./keymap.js";
export { escapeHtml, renderDockMarkup } from "./markup.js";
