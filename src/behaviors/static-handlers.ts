/**
 * Static behaviour handlers — the default handlers a static site runs, written
 * against small ports so a host (or a future framework adapter) can swap the
 * adapter behind each port without touching the handlers.
 *
 * The registry is `Partial` on purpose: kinds that no built-in contract declares
 * (`dialog-open`, `dialog-close`, `fullscreen-media`) get no handler, and the
 * conformance check makes that explicit. A host that registers a component
 * declaring one of those kinds supplies the handler through
 * `extendBehaviorHandlers` or its own environment.
 *
 * A payload that breaks a handler's rules (a cross-origin path, a `javascript:`
 * URL, an empty tab id) is refused with `InvalidBehaviorPayloadError`, which
 * dispatch reports as `INVALID_PAYLOAD`. The URL checks protect the visitor's
 * navigation; they are not an authorization check. The handlers read no tenant
 * data and send nothing.
 */
import type { BehaviorType, ComponentContract } from "../registry/component-contract.js";
import {
  InvalidBehaviorPayloadError,
  isSameOriginPath,
  prefixBasePath,
  TAB_SYNC_EVENT,
  TOAST_EVENT,
  type BehaviorEnvironment,
  type BehaviorHandler,
  type ExternalLinkPayload,
  type HashNavigatePayload,
  type RouteNavigatePayload,
  type TabSyncPayload,
  type ToastPayload,
} from "./dispatch.js";

// ---------------------------------------------------------------------------
// Ports
// ---------------------------------------------------------------------------

/** Navigation the handlers may perform. The DOM adapter is `createDomNavigation`. */
export interface NavigationPort {
  /** Navigate the current page to a same-origin path. */
  assign(url: string): void;
  /** Open an external URL without an opener; returns `false` when the browser blocks it. */
  open(url: string): boolean;
  /** Push a hash onto the current URL without scrolling. */
  pushHash(hash: string): void;
}

/** Scrolling and focus for `hash-navigate`. The DOM adapter is `createDomScroll`. */
export interface ScrollPort {
  /** Scroll the hash target into view; returns `false` when no such target exists. */
  scrollTo(hash: string, options: { readonly behavior: "auto" | "smooth" }): boolean;
  /** Move focus to the hash target; returns `false` when no such target exists. */
  focus(hash: string): boolean;
}

/** Document events for `tab-sync` and `toast`. The DOM adapter is `createDomEvents`. */
export interface EventPort {
  emit(type: string, detail: unknown): void;
  /** Subscribe to an event type; returns the unsubscribe function. */
  on(type: string, handler: (detail: unknown) => void): () => void;
}

/** The ports the default handlers are written against; each one can be swapped. */
export interface BehaviorPorts {
  readonly navigation: NavigationPort;
  readonly scroll: ScrollPort;
  readonly events: EventPort;
}

// ---------------------------------------------------------------------------
// DOM adapters
// ---------------------------------------------------------------------------

function resolveWindow(win: Window | undefined, adapter: string): Window {
  const resolved = win ?? (globalThis as { window?: Window }).window;
  if (!resolved) throw new Error(`${adapter} requires a browser window`);
  return resolved;
}

/** DOM `NavigationPort`. With no argument the window is resolved when a handler runs, so importing is safe anywhere. */
export function createDomNavigation(win?: Window): NavigationPort {
  return {
    assign(url) {
      resolveWindow(win, "createDomNavigation").location.assign(url);
    },
    open(url) {
      return resolveWindow(win, "createDomNavigation").open(url, "_blank", "noopener,noreferrer") !== null;
    },
    pushHash(hash) {
      const window = resolveWindow(win, "createDomNavigation");
      window.history.pushState(null, "", hash);
    },
  };
}

function hashTarget(win: Window, hash: string): Element | null {
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // A malformed escape is looked up as written.
  }
  return win.document.getElementById(id);
}

/** DOM `ScrollPort`. Reduced motion always wins over a requested smooth scroll. */
export function createDomScroll(win?: Window): ScrollPort {
  return {
    scrollTo(hash, options) {
      const window = resolveWindow(win, "createDomScroll");
      const target = hashTarget(window, hash);
      if (!target) return false;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduced ? "auto" : options.behavior });
      return true;
    },
    focus(hash) {
      const window = resolveWindow(win, "createDomScroll");
      const target = hashTarget(window, hash);
      if (!target) return false;
      const element = target as HTMLElement;
      if (!element.hasAttribute("tabindex")) element.setAttribute("tabindex", "-1");
      element.focus({ preventScroll: true });
      return true;
    },
  };
}

interface ToastDetail {
  readonly message: string;
  readonly severity: "info" | "success" | "warning" | "error";
  readonly duration: number;
}

/** Render one toast as a live region. Text only: the message is never parsed as markup. */
function renderToast(win: Window, detail: ToastDetail): void {
  const element = win.document.createElement("div");
  element.setAttribute("data-cms-toast", detail.severity);
  element.setAttribute("role", detail.severity === "error" || detail.severity === "warning" ? "alert" : "status");
  element.setAttribute("aria-live", detail.severity === "error" ? "assertive" : "polite");
  element.textContent = detail.message;
  element.style.cssText =
    "position:fixed;left:50%;bottom:1.5rem;transform:translateX(-50%);z-index:2147483647;" +
    "max-width:min(90vw,28rem);padding:0.75rem 1rem;border-radius:0.5rem;background:#111827;color:#f9fafb;" +
    "font:500 0.875rem/1.4 system-ui,sans-serif;box-shadow:0 10px 30px rgb(0 0 0 / 0.35)";
  win.document.body.appendChild(element);
  win.setTimeout(() => element.remove(), detail.duration);
}

/**
 * DOM `EventPort`: emits document `CustomEvent`s. A `cms:toast` event is also
 * rendered as an accessible live region, so the default toast handler is visible
 * with no host code; a host that swaps this port renders toasts itself.
 */
export function createDomEvents(win?: Window): EventPort {
  return {
    emit(type, detail) {
      const window = resolveWindow(win, "createDomEvents");
      window.document.dispatchEvent(new (window as Window & typeof globalThis).CustomEvent(type, { detail }));
      if (type === TOAST_EVENT) renderToast(window, detail as ToastDetail);
    },
    on(type, handler) {
      const window = resolveWindow(win, "createDomEvents");
      const listener = (event: Event) => handler((event as CustomEvent).detail);
      window.document.addEventListener(type, listener);
      return () => window.document.removeEventListener(type, listener);
    },
  };
}

/** The default ports: DOM adapters over the given window, or the ambient one at call time. */
export function createDomPorts(win?: Window): BehaviorPorts {
  return { navigation: createDomNavigation(win), scroll: createDomScroll(win), events: createDomEvents(win) };
}

// ---------------------------------------------------------------------------
// Default handlers
// ---------------------------------------------------------------------------

function refuse(message: string): never {
  throw new InvalidBehaviorPayloadError(message);
}

function routeNavigate(ports: BehaviorPorts): (payload: RouteNavigatePayload) => void {
  return (payload) => {
    if (!isSameOriginPath(payload.path)) {
      refuse(`route-navigate path must be a same-origin path: '${payload.path}'.`);
    }
    ports.navigation.assign(prefixBasePath(payload.basePath, payload.path));
  };
}

function hashNavigate(ports: BehaviorPorts): (payload: HashNavigatePayload) => void {
  return (payload) => {
    if (!/^#[^\s#]+$/.test(payload.hash)) refuse(`hash-navigate hash must look like '#section': '${payload.hash}'.`);
    if (!ports.scroll.scrollTo(payload.hash, { behavior: "smooth" })) {
      refuse(`hash-navigate target does not exist: '${payload.hash}'.`);
    }
    ports.navigation.pushHash(payload.hash);
    ports.scroll.focus(payload.hash);
  };
}

function externalLink(ports: BehaviorPorts): (payload: ExternalLinkPayload) => void {
  return (payload) => {
    let url: URL;
    try {
      url = new URL(payload.url);
    } catch {
      refuse(`external-link url is not a URL: '${payload.url}'.`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      refuse(`external-link url must be http: or https: '${payload.url}'.`);
    }
    if (url.username !== "" || url.password !== "") {
      refuse("external-link url must not carry credentials.");
    }
    if (!ports.navigation.open(url.href)) throw new Error("The browser blocked the external link.");
  };
}

function tabSync(ports: BehaviorPorts): (payload: TabSyncPayload) => void {
  return (payload) => {
    if (payload.tabGroupId.trim() === "" || payload.tabId.trim() === "") {
      refuse("tab-sync needs a non-empty tabGroupId and tabId.");
    }
    ports.events.emit(TAB_SYNC_EVENT, { tabGroupId: payload.tabGroupId, tabId: payload.tabId });
  };
}

function toast(ports: BehaviorPorts): (payload: ToastPayload) => void {
  return (payload) => {
    if (payload.message.trim() === "") refuse("toast needs a non-empty message.");
    const duration = payload.duration ?? 5000;
    if (!Number.isFinite(duration) || duration <= 0) refuse("toast duration must be a positive number.");
    ports.events.emit(TOAST_EVENT, { message: payload.message, severity: payload.severity ?? "info", duration });
  };
}

/**
 * Build the default handlers over the given ports. Swap one port to change how
 * navigation, scrolling or events happen without changing the handlers.
 */
export function createStaticBehaviorHandlers(
  ports: BehaviorPorts = createDomPorts(),
): Readonly<Partial<Record<BehaviorType, BehaviorHandler>>> {
  return Object.freeze({
    "route-navigate": routeNavigate(ports),
    "hash-navigate": hashNavigate(ports),
    "external-link": externalLink(ports),
    "tab-sync": tabSync(ports),
    toast: toast(ports),
  });
}

/**
 * The typed handler registry the static engine builds its environment from.
 * `Partial` on purpose: `dialog-open`, `dialog-close` and `fullscreen-media`
 * have no static handler until a built-in contract declares one.
 */
export const STATIC_BEHAVIOR_HANDLERS: Readonly<Partial<Record<BehaviorType, BehaviorHandler>>> =
  createStaticBehaviorHandlers();

// ---------------------------------------------------------------------------
// Extension
// ---------------------------------------------------------------------------

/** Thrown when `extendBehaviorHandlers` would replace a handler that already exists. */
export class BehaviorHandlerCollisionError extends Error {
  readonly kind: BehaviorType;
  constructor(kind: BehaviorType) {
    super(`A behavior handler is already registered for kind '${kind}'.`);
    this.name = "BehaviorHandlerCollisionError";
    this.kind = kind;
  }
}

/**
 * Add handlers for kinds the base registry does not cover. Registering a kind
 * that already has a handler is a collision, never last-write-wins.
 */
export function extendBehaviorHandlers(
  base: Readonly<Partial<Record<BehaviorType, BehaviorHandler>>>,
  extra: Readonly<Partial<Record<BehaviorType, BehaviorHandler>>>,
): Readonly<Partial<Record<BehaviorType, BehaviorHandler>>> {
  const merged: Partial<Record<BehaviorType, BehaviorHandler>> = { ...base };
  for (const [kind, handler] of Object.entries(extra)) {
    if (handler === undefined) continue;
    if (Object.hasOwn(merged, kind)) throw new BehaviorHandlerCollisionError(kind as BehaviorType);
    merged[kind as BehaviorType] = handler as BehaviorHandler;
  }
  return Object.freeze(merged);
}

/** A handler registry as the environment dispatch consumes. */
export function createStaticBehaviorEnvironment(
  handlers: Readonly<Partial<Record<BehaviorType, BehaviorHandler>>> = STATIC_BEHAVIOR_HANDLERS,
): BehaviorEnvironment {
  return Object.freeze({ ...handlers }) as BehaviorEnvironment;
}

// ---------------------------------------------------------------------------
// Conformance
// ---------------------------------------------------------------------------

/** One declared kind with no handler, named by component so the failure is actionable. */
export interface MissingBehaviorHandler {
  readonly component: string;
  readonly kind: BehaviorType;
}

export interface BehaviorConformance {
  readonly ok: boolean;
  /** Every kind declared by the given contracts, sorted. */
  readonly declaredKinds: readonly BehaviorType[];
  /** Declared kinds with no handler, by component then kind. Empty when `ok`. */
  readonly missing: readonly MissingBehaviorHandler[];
}

/**
 * The conformance check: every kind in the union of `declaredBehaviors` over the
 * given contracts must have a handler, so no declared behaviour is a silent
 * no-op in a static site. Registration is never refused; a host that extends the
 * registry supplies the handler or accepts the validation warning.
 */
export function checkBehaviorConformance(
  contracts: Readonly<Record<string, Pick<ComponentContract, "declaredBehaviors">>>,
  handlers: Readonly<Partial<Record<BehaviorType, BehaviorHandler>>> = STATIC_BEHAVIOR_HANDLERS,
): BehaviorConformance {
  const declared = new Set<BehaviorType>();
  const missing: MissingBehaviorHandler[] = [];
  for (const component of Object.keys(contracts).sort()) {
    for (const kind of contracts[component]?.declaredBehaviors ?? []) {
      declared.add(kind);
      if (typeof handlers[kind] !== "function") missing.push({ component, kind });
    }
  }
  missing.sort((a, b) => a.component.localeCompare(b.component) || a.kind.localeCompare(b.kind));
  return { ok: missing.length === 0, declaredKinds: [...declared].sort(), missing };
}
