/**
 * React render entry point — @botanarede/sdk/react/render.
 *
 * The SDK's React render engine: a published revision plus the binding data the API read becomes a static release (HTML
 * per route, `404.html`, `robots.txt`, `sitemap.xml`, the shared theme stylesheet `/_cms/theme.css`, the shared runtime
 * bundle, public data files and the schema-4 manifest). Non-API and fully implemented here. Pure: no port, no `fetch`,
 * no `node:` module, no environment.
 * The shapes it produces (manifest, release file, data file, problems) are contracts in `./contracts`.
 * It also exports the neutral helpers of `/render`, so the bundled engine (`/react/render/engine`) is complete.
 */
export * from "../../render/index.js";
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
export { robotsTxt, sitemapXml, jsonLdBlocks, tagBootstrap } from "./seo.js";
