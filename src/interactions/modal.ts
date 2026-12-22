/**
 * Native dialog modal helpers — framework-free core.
 *
 * A minimal adapter over the native HTMLDialogElement with port abstraction
 * for host customization. No framework imports, no node: built-ins, no globals leaked.
 */

export interface ModalOptions {
  /**
   * Focus target to restore on close.
   * undefined = capture document.activeElement at open;
   * null = do not restore.
   */
  returnFocus?: HTMLElement | null;
  /**
   * Lock scroll while modal is open. Defaults to true.
   */
  lockScroll?: boolean;
  /**
   * Called after close cleanup completes.
   */
  onClose?: () => void;
  /**
   * Optional port to delegate open/close operations.
   * If not provided, uses the default native adapter.
   */
  port?: ModalPort;
}

export interface ModalHandle {
  readonly dialog: HTMLDialogElement;
  close(): void;
}

export interface ModalPort {
  open(dialog: HTMLDialogElement, options?: ModalOptions): ModalHandle;
  close(dialog: HTMLDialogElement): void;
}

interface DialogState {
  returnFocus: HTMLElement | null | undefined;
  onClose?: () => void;
  scrollLocked: boolean;
  cleanupRegistered: boolean;
}

const dialogStates = new WeakMap<HTMLDialogElement, DialogState>();

interface ScrollLockState {
  count: number;
  savedDocumentElementOverflow: string | null;
  savedBodyOverflow: string | null;
}

const scrollLockStates = new WeakMap<Document, ScrollLockState>();

function isFocusable(element: HTMLElement): boolean {
  const tagName = element.tagName.toLowerCase();

  // Links with href
  if (tagName === "a" && element.hasAttribute("href")) return true;

  // Enabled form controls
  if (tagName === "button" || tagName === "input" || tagName === "select" || tagName === "textarea") {
    return !element.hasAttribute("disabled");
  }

  // Iframe
  if (tagName === "iframe") return true;

  // Contenteditable
  if (element.isContentEditable) return true;

  // Explicit tabindex (not -1)
  const tabindex = element.getAttribute("tabindex");
  if (tabindex !== null && tabindex !== "-1") return true;

  return false;
}

function findFirstFocusable(container: HTMLElement): HTMLElement | null {
  const candidates = container.querySelectorAll<HTMLElement>(
    "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex='-1']), [contenteditable]",
  );

  for (const candidate of Array.from(candidates)) {
    if (isFocusable(candidate)) {
      return candidate;
    }
  }

  return null;
}

function lockScroll(document: Document): void {
  let state = scrollLockStates.get(document);
  if (!state) {
    const documentElement = document.documentElement;
    const body = document.body;

    state = {
      count: 0,
      savedDocumentElementOverflow: documentElement.style.overflow,
      savedBodyOverflow: body.style.overflow,
    };
    scrollLockStates.set(document, state);

    documentElement.style.overflow = "hidden";
    body.style.overflow = "hidden";
  }

  state.count++;
}

function unlockScroll(document: Document): void {
  const state = scrollLockStates.get(document);
  if (!state) return;

  state.count--;
  if (state.count === 0) {
    const documentElement = document.documentElement;
    const body = document.body;

    if (state.savedDocumentElementOverflow !== null) {
      documentElement.style.overflow = state.savedDocumentElementOverflow;
    } else {
      documentElement.style.removeProperty("overflow");
    }

    if (state.savedBodyOverflow !== null) {
      body.style.overflow = state.savedBodyOverflow;
    } else {
      body.style.removeProperty("overflow");
    }

    scrollLockStates.delete(document);
  }
}

function isBackdropClick(event: MouseEvent, dialog: HTMLDialogElement): boolean {
  if (event.target !== dialog) return false;

  const rect = dialog.getBoundingClientRect();

  // Zero-size rect (jsdom) = backdrop
  if (rect.width === 0 && rect.height === 0) return true;

  const clientX = event.clientX;
  const clientY = event.clientY;

  // Click outside the dialog bounds
  return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
}

function registerCleanup(dialog: HTMLDialogElement, state: DialogState): void {
  if (state.cleanupRegistered) return;

  const cleanup = () => {
    if (!dialogStates.has(dialog)) return;

    dialog.removeEventListener("click", handleClick);
    dialog.removeEventListener("close", handleClose);
    dialog.removeEventListener("cancel", handleCancel);

    // In jsdom, the dialog doesn't auto-close, so remove the open attribute manually
    if (typeof dialog.close !== "function" && dialog.hasAttribute("open")) {
      dialog.removeAttribute("open");
    }

    if (state.scrollLocked) {
      unlockScroll(dialog.ownerDocument);
    }

    dialogStates.delete(dialog);

    if (state.returnFocus !== null && state.returnFocus !== undefined) {
      if (state.returnFocus.isConnected) {
        state.returnFocus.focus();
      }
    }

    if (state.onClose) {
      state.onClose();
    }
  };

  const handleClick = (event: MouseEvent) => {
    if (isBackdropClick(event, dialog)) {
      event.preventDefault();
      // Close via dialog.close() when available, else remove open attribute
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
        // Ensure cleanup runs even if close event doesn't fire
        const closeEvent = new Event("close");
        dialog.dispatchEvent(closeEvent);
      }
    }
  };

  const handleClose = () => {
    cleanup();
  };

  const handleCancel = (_event: Event) => {
    // Do not preventDefault; let native close proceed
    // Cleanup will run on the close event
  };

  dialog.addEventListener("click", handleClick);
  dialog.addEventListener("close", handleClose);
  dialog.addEventListener("cancel", handleCancel);

  state.cleanupRegistered = true;
}

export const nativeDialogModalPort: ModalPort = {
  open(dialog: HTMLDialogElement, options?: ModalOptions): ModalHandle {
    // Opening an already-open dialog is a no-op for listeners and scroll lock
    if (dialogStates.has(dialog)) {
      return {
        dialog,
        close: () => this.close(dialog),
      };
    }

    const returnFocus = options?.returnFocus !== null ? (options?.returnFocus ?? document.activeElement) : null;

    const state: DialogState = {
      returnFocus: returnFocus as HTMLElement | null | undefined,
      onClose: options?.onClose,
      scrollLocked: options?.lockScroll !== false,
      cleanupRegistered: false,
    };

    dialogStates.set(dialog, state);

    // Open the dialog
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      // Guarded fallback for jsdom/unit environments
      dialog.setAttribute("open", "");
    }

    // Lock scroll if requested
    if (state.scrollLocked) {
      lockScroll(dialog.ownerDocument);
    }

    // Register cleanup handlers
    registerCleanup(dialog, state);

    // Move focus to first focusable descendant or the dialog itself
    const firstFocusable = findFirstFocusable(dialog);
    if (firstFocusable) {
      firstFocusable.focus();
    } else {
      // Focus the dialog itself
      if (!dialog.hasAttribute("tabindex")) {
        dialog.setAttribute("tabindex", "-1");
      }
      dialog.focus();
    }

    return {
      dialog,
      close: () => this.close(dialog),
    };
  },

  close(dialog: HTMLDialogElement): void {
    const state = dialogStates.get(dialog);
    if (!state) {
      // Dialog is not open, no-op
      return;
    }

    // Close via dialog.close() when available, else remove open attribute
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      // Ensure cleanup runs even if close event doesn't fire
      if (state.cleanupRegistered) {
        const closeEvent = new Event("close");
        dialog.dispatchEvent(closeEvent);
      }
    }
  },
};

export function openModal(dialog: HTMLDialogElement, options?: ModalOptions): ModalHandle {
  const port = options?.port ?? nativeDialogModalPort;
  return port.open(dialog, options);
}

export function closeModal(dialog: HTMLDialogElement, port?: ModalPort): void {
  const resolvedPort = port ?? nativeDialogModalPort;
  resolvedPort.close(dialog);
}
