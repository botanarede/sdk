/**
 * Focus utilities — framework-free core.
 *
 * Helpers for moving focus to arbitrary DOM elements with tabindex handling.
 */

/**
 * Focus the target element, adding tabindex="-1" only when it has no tabindex
 * and is not natively focusable. Returns whether the target became the active
 * element. Returns false for null/undefined/disconnected elements.
 */
export function moveFocusTo(target: HTMLElement | null | undefined): boolean {
  if (!target || !target.isConnected) {
    return false;
  }

  const hasTabindex = target.hasAttribute("tabindex");
  const isNativelyFocusable = isNativelyFocusableElement(target);

  // Add tabindex="-1" only when needed
  if (!hasTabindex && !isNativelyFocusable) {
    target.setAttribute("tabindex", "-1");
  }

  target.focus();

  return document.activeElement === target;
}

function isNativelyFocusableElement(element: HTMLElement): boolean {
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

  return false;
}
