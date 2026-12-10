/**
 * Static Routing — how the local dev server answers a request from a release manifest.
 *
 * Pure: the manifest and a path in, the status, file and headers out. It applies what the manifest asks of a host:
 * clean URLs without a trailing slash, the 301 redirects, `404.html` with status 404, the header sets, cache classes
 * and `noindex` of the header rules. The manifest's own path is served too (it is not in its file map).
 */
import {
  RELEASE_MANIFEST_PATH,
  type ReleaseCacheClass,
  type ReleaseManifest,
} from "../contracts/render/release-manifest.js";

export type StaticRoute =
  | { readonly status: 200 | 404; readonly file: string; readonly headers: Readonly<Record<string, string>> }
  | { readonly status: 301; readonly location: string; readonly headers: Readonly<Record<string, string>> };

/** Cache-Control of each cache class (the values a host config writer uses). */
const CACHE_HEADERS: Readonly<Record<ReleaseCacheClass, Readonly<Record<string, string>>>> = {
  page: {},
  immutable: { "Cache-Control": "public, max-age=31536000, immutable" },
  "no-cache": { "Cache-Control": "no-cache" },
  data: { "Cache-Control": "public, max-age=60" },
};

function matches(pattern: string, path: string): boolean {
  if (pattern.endsWith("/**")) return path.startsWith(pattern.slice(0, -2)) || path === pattern.slice(0, -3);
  return pattern === path;
}

/** The headers the manifest's rules give a served path, in rule order (later rules win), plus its content type. */
export function headersFor(manifest: ReleaseManifest, path: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const rule of manifest.headerRules) {
    if (!matches(rule.match, path)) continue;
    if (rule.set) Object.assign(headers, manifest.headerSets[rule.set]);
    if (rule.cache) Object.assign(headers, CACHE_HEADERS[rule.cache]);
    if (rule.noindex) headers["X-Robots-Tag"] = "noindex";
  }
  const type = path === RELEASE_MANIFEST_PATH ? "application/json" : manifest.files[path]?.type;
  if (type) headers["Content-Type"] = type;
  return headers;
}

/** Answers one request path (already URL-decoded, query removed). */
export function routeRequest(manifest: ReleaseManifest, pathname: string): StaticRoute {
  const redirect = manifest.redirects.find((r) => r.from === pathname);
  if (redirect) return { status: 301, location: redirect.to, headers: headersFor(manifest, pathname) };
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return { status: 301, location: pathname.replace(/\/+$/, "") || "/", headers: headersFor(manifest, pathname) };
  }
  const routed = manifest.routes[pathname];
  if (routed) return { status: 200, file: routed, headers: headersFor(manifest, routed) };
  // Clean URLs: a route's `.html` file answers only under its clean path.
  const isRouteFile = Object.values(manifest.routes).includes(pathname);
  if (!isRouteFile && (manifest.files[pathname] || pathname === RELEASE_MANIFEST_PATH)) {
    return { status: 200, file: pathname, headers: headersFor(manifest, pathname) };
  }
  return { status: 404, file: manifest.notFound, headers: headersFor(manifest, manifest.notFound) };
}
