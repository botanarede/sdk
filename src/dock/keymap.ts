import type { DockStore } from "./store.js";

export const DOCK_KEYMAP = {
  End: 100,
  Home: 50,
  ArrowUp: 5,
  ArrowRight: 5,
  ArrowDown: -5,
  ArrowLeft: -5,
  "Alt+Shift+M": "maximize",
  "Alt+Shift+K": "minimize",
} as const;

export interface DockKeyEventLike {
  key: string;
  altKey?: boolean;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  target?: unknown;
  currentTarget?: unknown;
  part?: string;
  dockPart?: string;
  preventDefault?: () => void;
}

function elementPart(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return undefined;

  const candidate = value as {
    dataset?: { dockPart?: unknown };
    getAttribute?: (name: string) => string | null;
    role?: unknown;
    parentElement?: unknown;
  };

  if (typeof candidate.getAttribute === "function") {
    const part = candidate.getAttribute("data-dock-part");
    if (part) return part;
    if (candidate.getAttribute("role") === "separator") return "separator";
  }
  if (typeof candidate.dataset?.dockPart === "string") return candidate.dataset.dockPart;
  if (candidate.role === "separator") return "separator";
  if (candidate.parentElement && candidate.parentElement !== value) {
    return elementPart(candidate.parentElement);
  }
  return undefined;
}

function isSeparatorPart(part: string | undefined): boolean {
  return part === "separator" || part === "resizer";
}

/**
 * True when the event belongs to the resize separator. Plain event-like objects without a target
 * are treated as separator events so non-DOM adapters can drive the same key map.
 */
export function isDockSeparatorEvent(event: DockKeyEventLike): boolean {
  if (isSeparatorPart(event.part) || isSeparatorPart(event.dockPart)) return true;

  const target = event.target ?? event.currentTarget;
  if (target === undefined || target === null) return true;
  return isSeparatorPart(elementPart(target));
}

export function handleDockKey(store: DockStore, event: DockKeyEventLike): boolean {
  const key = event.key;

  if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey) {
    const lowered = key.toLowerCase();
    if (lowered === "m") {
      event.preventDefault?.();
      const state = store.get();
      if (state.open && (state.maximized || state.heightPct >= 100)) store.restore();
      else store.maximize();
      return true;
    }
    if (lowered === "k") {
      event.preventDefault?.();
      if (store.get().open) store.minimize();
      else store.restore();
      return true;
    }
  }

  if (event.altKey || event.ctrlKey || event.metaKey) return false;
  if (!isDockSeparatorEvent(event)) return false;

  if (key === "End") {
    event.preventDefault?.();
    store.setHeight(DOCK_KEYMAP.End);
    return true;
  }
  if (key === "Home") {
    event.preventDefault?.();
    store.setHeight(DOCK_KEYMAP.Home);
    return true;
  }
  if (key === "ArrowUp" || key === "ArrowRight") {
    event.preventDefault?.();
    store.setHeight(store.get().heightPct + DOCK_KEYMAP[key]);
    return true;
  }
  if (key === "ArrowDown" || key === "ArrowLeft") {
    event.preventDefault?.();
    store.setHeight(store.get().heightPct + DOCK_KEYMAP[key]);
    return true;
  }

  return false;
}
