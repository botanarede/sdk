/**
 * The one rule for a plain CSS value (a colour) taken from a document: no quote, `;`, braces, angle brackets or
 * backslash, no `url(`, at most 64 characters. Internal: not exported from the entry.
 */
const PLAIN_CSS_VALUE = /^[#A-Za-z0-9(),.%\s/-]{1,64}$/;

export function isPlainCssValue(value: unknown): value is string {
  return typeof value === "string" && PLAIN_CSS_VALUE.test(value) && !/url\s*\(/i.test(value);
}
