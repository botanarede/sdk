/**
 * Release helpers entry point — @botanarede/sdk/render.
 *
 * The framework-neutral part of a static release: base path, data binding plans, export checks, hashes, the pure
 * theme-CSS function and parity comparison. Pure: no port, no `fetch`, no `node:` module, no environment, and no
 * framework. The renderer that turns a revision into a release is per framework; React's is
 * `@botanarede/sdk/react/render`.
 */
export { normalizeBasePath, prefixUrl, prefixSrcset, prefixCssUrls } from "./base-path.js";
export type { BasePathResult } from "./base-path.js";
export { planBinding, applyDeferred, todayIn } from "./binding.js";
export type { BindingPlan, BindingPlanResult, SupersetQuery } from "./binding.js";
export { checkExportConfig, checkRedirects, logoOnlyProblems, SAFE_ROUTE_PATTERN } from "./export-checks.js";
export type { ExportProblem } from "./export-checks.js";
export { sha256Hex, cspHash, canonicalJson } from "./hash.js";
export { THEME_CSS_PATH, themeCss, themeCssContract } from "./theme-css.js";
export { THEME_FIELD_CLASSES } from "../schema/index.js";
export type { ThemeField, ThemeFieldClass } from "../schema/index.js";
export type { SitePayload, PayloadBinding } from "./site-payload.js";
export {
  parityExtract,
  parityDifferences,
  bodyMarkup,
  visibleText,
  linksOf,
  metadataOf,
  jsonLdOf,
  logosOf,
} from "./parity.js";
export type { ParityExtract, ParityKind } from "./parity.js";
