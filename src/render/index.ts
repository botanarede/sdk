/**
 * Render entry point — @botanarede/sdk/render.
 *
 * The SDK's own render engine: a published revision plus the binding data the API read becomes a static release (HTML
 * per route, `404.html`, `robots.txt`, `sitemap.xml`, the shared runtime bundle, public data files and the schema-4
 * manifest). Non-API and fully implemented here. Pure: no port, no `fetch`, no `node:` module, no environment.
 * The shapes it produces (manifest, release file, data file, problems) are contracts in `./contracts`.
 */
export { renderRelease, renderPage, bindingPlansOf, routeFile, RUNTIME_PATH_PATTERN } from "./render-release.js";
export type {
  CspOrigins,
  EngineAssets,
  EngineFile,
  RenderData,
  RenderInput,
  RenderPageResult,
  RenderReleaseResult,
} from "./render-release.js";
export { normalizeBasePath, prefixUrl, prefixSrcset, prefixCssUrls } from "./base-path.js";
export type { BasePathResult } from "./base-path.js";
export { planBinding, applyDeferred, todayIn } from "./binding.js";
export type { BindingPlan, BindingPlanResult, SupersetQuery } from "./binding.js";
export { checkExportConfig, checkRedirects, logoOnlyProblems, SAFE_ROUTE_PATTERN } from "./export-checks.js";
export type { ExportProblem } from "./export-checks.js";
export { sha256Hex, cspHash, canonicalJson } from "./hash.js";
export { robotsTxt, sitemapXml, jsonLdBlocks, tagBootstrap } from "./seo.js";
export type { SitePayload, PayloadBinding } from "./site-app.js";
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
