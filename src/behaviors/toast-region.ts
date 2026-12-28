/**
 * Toast Region — framework-free toast port and DOM adapter.
 *
 * ToastPort defines the interface to show/dismiss toasts; createDomToastRegion
 * provides a DOM-based implementation with ARIA live regions. The adapter owns
 * one region per page, appended to the document body when first shown.
 *
 * Architecture: ports inject the toast transport; this module holds no React,
 * no framework. The DOM adapter is opt-in and only reached from the browser runtime.
 */

import { uiText } from "../text/index.js";

/** Severity levels for toast messages. */
export type ToastSeverity = "info" | "success" | "warning" | "error";

/** A toast message shown to the user. */
export interface ToastMessage {
  /** Unique identifier for dismissal. */
  readonly id: string;
  /** The message text. */
  readonly message: string;
  /** Severity level affecting style and ARIA role. */
  readonly severity: ToastSeverity;
  /** Auto-dismiss duration in milliseconds; undefined means no auto-dismiss. */
  readonly duration?: number;
}

/** Port for showing and dismissing toasts. */
export interface ToastPort {
  /** Show a toast; returns its id for dismissal. */
  show(message: Omit<ToastMessage, "id">): string;
  /** Dismiss a toast by id; no-op if already gone. */
  dismiss(id: string): void;
  /** Dismiss all toasts. */
  dismissAll(): void;
}

/** Default auto-dismiss duration in milliseconds. */
const DEFAULT_DURATION = 5000;

/** Unique ID counter for toasts. */
let nextToastId = 1;

/** CSS for the toast region, injected once. */
const TOAST_REGION_CSS = `
.cms-toast-region {
  position: fixed;
  bottom: 1rem;
  right: 1rem;
  z-index: 9999;
  display: flex;
  flex-direction: column-reverse;
  gap: 0.5rem;
  max-width: min(24rem, calc(100vw - 2rem));
  pointer-events: none;
}
.cms-toast {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  background: var(--cms-color-surface, #fff);
  color: var(--cms-color-text, #1f2937);
  border: 1px solid var(--cms-color-border, #e5e7eb);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  font-size: 0.875rem;
  line-height: 1.5;
  pointer-events: auto;
  animation: cms-toast-enter 0.2s ease-out;
}
.cms-toast[data-severity="success"] {
  border-left: 4px solid var(--cms-color-success, #10b981);
  background: var(--cms-color-surface, #f9fafb);
  color: var(--cms-color-text, #111827);
}
.cms-toast[data-severity="error"] {
  border-left: 4px solid var(--cms-color-error, #ef4444);
  background: var(--cms-color-surface, #f9fafb);
  color: var(--cms-color-text, #111827);
}
.cms-toast[data-severity="warning"] {
  border-left: 4px solid var(--cms-color-warning, #f59e0b);
  background: var(--cms-color-surface, #f9fafb);
  color: var(--cms-color-text, #111827);
}
.cms-toast[data-severity="info"] {
  border-left: 4px solid var(--cms-color-info, var(--cms-color-accent, #3b82f6));
  background: var(--cms-color-surface, #f9fafb);
  color: var(--cms-color-text, #111827);
}
.cms-toast-message {
  flex: 1;
  margin: 0;
}
.cms-toast-dismiss {
  flex-shrink: 0;
  padding: 0.25rem;
  background: transparent;
  border: none;
  cursor: pointer;
  color: inherit;
  opacity: 0.6;
  font-size: 1.25rem;
  line-height: 1;
}
.cms-toast-dismiss:hover {
  opacity: 1;
}
@keyframes cms-toast-enter {
  from {
    opacity: 0;
    transform: translateY(0.5rem);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
`.trim();

/**
 * Create a DOM-based toast region. One region per page; appended to body on first toast.
 *
 * @param doc The document to append the region to (defaults to global document).
 */
export function createDomToastRegion(doc: Document = document): ToastPort {
  let region: HTMLElement | null = null;
  let styleInjected = false;
  const timers = new Map<string, number>();

  function ensureRegion(): HTMLElement {
    if (!region) {
      // Inject CSS once.
      if (!styleInjected) {
        const style = doc.createElement("style");
        style.textContent = TOAST_REGION_CSS;
        doc.head.appendChild(style);
        styleInjected = true;
      }
      // Create the region container.
      region = doc.createElement("div");
      region.className = "cms-toast-region";
      region.setAttribute("aria-live", "polite");
      region.setAttribute("aria-atomic", "false");
      doc.body.appendChild(region);
    }
    return region;
  }

  function createToastElement(toast: ToastMessage, onDismiss: () => void): HTMLElement {
    const el = doc.createElement("div");
    el.className = "cms-toast";
    el.setAttribute("data-toast-id", toast.id);
    el.setAttribute("data-severity", toast.severity);
    // Error toasts use role="alert" for immediate announcement.
    el.setAttribute("role", toast.severity === "error" ? "alert" : "status");

    const message = doc.createElement("p");
    message.className = "cms-toast-message";
    message.textContent = toast.message;

    const dismiss = doc.createElement("button");
    dismiss.className = "cms-toast-dismiss";
    dismiss.setAttribute("type", "button");
    dismiss.setAttribute("aria-label", uiText("ui.toast.dismiss"));
    dismiss.textContent = "×";
    dismiss.addEventListener("click", onDismiss);

    el.appendChild(message);
    el.appendChild(dismiss);
    return el;
  }

  function dismiss(id: string): void {
    const timer = timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timers.delete(id);
    }
    const el = region?.querySelector(`[data-toast-id="${id}"]`);
    if (el) {
      el.remove();
    }
  }

  return {
    show(input) {
      const id = `toast-${nextToastId++}`;
      const toast: ToastMessage = {
        id,
        message: input.message,
        severity: input.severity ?? "info",
        duration: input.duration ?? DEFAULT_DURATION,
      };

      const container = ensureRegion();
      const el = createToastElement(toast, () => dismiss(id));
      container.appendChild(el);

      // Auto-dismiss after duration.
      if (toast.duration !== undefined && toast.duration > 0) {
        const timer = window.setTimeout(() => {
          timers.delete(id);
          dismiss(id);
        }, toast.duration);
        timers.set(id, timer);
      }

      return id;
    },
    dismiss,
    dismissAll() {
      for (const id of timers.keys()) {
        dismiss(id);
      }
      if (region) {
        region.innerHTML = "";
      }
    },
  };
}
