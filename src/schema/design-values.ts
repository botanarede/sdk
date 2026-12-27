/**
 * Internal safety predicates shared with the design entry. Keeping them under `src/schema`
 * lets the design leaf import the schema without reaching into the root entry.
 */
export { isPlainCssValue } from "../core/css-value.js";
export { isSafeHref } from "../core/safe-href.js";
