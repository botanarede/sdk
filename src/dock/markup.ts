import { clampHeight, DOCK_DEFAULT_HEIGHT, DOCK_MAX_HEIGHT, DOCK_MIN_HEIGHT, type DockState } from "./store.js";

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

function hidden(value: boolean): string {
  return value ? " hidden" : "";
}

/**
 * Static, framework-free rendering of the dock shell. The output carries no style, script or
 * event-handler attribute; behaviour is attached by an adapter through the data-dock-part names.
 */
export function renderDockMarkup(state: Readonly<Partial<DockState>> = {}): string {
  const requestedOpen = state.open ?? true;
  const minimized = state.minimized ?? !requestedOpen;
  const open = requestedOpen && !minimized;
  const heightPct = clampHeight(state.heightPct ?? DOCK_DEFAULT_HEIGHT);
  const maximized = state.maximized ?? heightPct === DOCK_MAX_HEIGHT;
  const title = typeof state.title === "string" ? state.title : "Dock";
  const escapedTitle = escapeHtml(title);
  const height = `${heightPct}%`;
  const toggleLabel = maximized ? "Restore dock" : "Maximize dock";

  return [
    `<section data-dock-part="dock" data-open="${open}" data-minimized="${minimized}" data-maximized="${maximized}" aria-label="${escapedTitle}">`,
    `<div data-dock-part="resizer"${hidden(!open)}>`,
    `<div data-dock-part="separator" role="separator" aria-orientation="horizontal" aria-label="Resize dock" aria-valuemin="${DOCK_MIN_HEIGHT}" aria-valuemax="${DOCK_MAX_HEIGHT}" aria-valuenow="${heightPct}" tabindex="0"></div>`,
    `</div>`,
    `<div data-dock-part="bar">`,
    `<span data-dock-part="title">${escapedTitle}</span>`,
    `<span data-dock-part="height">${height}</span>`,
    `<button type="button" data-dock-part="minimize" aria-label="Minimize dock"${hidden(!open)}>Minimize</button>`,
    `<button type="button" data-dock-part="maximize" aria-label="${toggleLabel}" aria-pressed="${maximized}">${maximized ? "Restore" : "Maximize"}</button>`,
    `<button type="button" data-dock-part="restore" aria-label="Restore dock"${hidden(open)}>Restore</button>`,
    `</div>`,
    `<div data-dock-part="content"${hidden(!open)}></div>`,
    `</section>`,
  ].join("");
}
