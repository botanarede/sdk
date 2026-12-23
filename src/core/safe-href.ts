/**
 * The one href scheme allowlist: a link target is `http`, `https`, `mailto`, `tel`, relative (a path, `?query` or no
 * scheme at all) or a `#` fragment. Everything else (`javascript:`, `data:`, `vbscript:`, `file:`, any other scheme)
 * is refused. Every anchor `href` taken from a document goes through `safeHref`. Internal: not exported from the entry.
 *
 * Output hardening only. Who may publish a document and what it may contain is decided by the backend; nothing here is
 * a security control on its own.
 */
const ALLOWED_SCHEMES: ReadonlySet<string> = new Set(["http", "https", "mailto", "tel"]);

/** Whether `value` is an allowed link target. A scheme is read the way a browser reads it: leading and embedded control characters and spaces are dropped first, so `java\tscript:` is `javascript:`. */
export function isSafeHref(value: unknown): value is string {
  if (typeof value !== "string") return false;
  // eslint-disable-next-line no-control-regex -- browsers ignore these characters inside a URL scheme
  const compact = value.replace(/[\u0000-\u0020]/g, "");
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(compact);
  return scheme === null || ALLOWED_SCHEMES.has(scheme[1]!.toLowerCase());
}

/** `value` unchanged when it is an allowed link target, else `undefined` (the anchor then renders without `href`). */
export function safeHref(value: unknown): string | undefined {
  return isSafeHref(value) ? value : undefined;
}
