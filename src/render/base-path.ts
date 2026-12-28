/**
 * Base-path handling for static releases served under a path prefix (for example a project site at `/<repo>/`).
 * Pure TypeScript with no framework import, so a later framework adapter can reuse it. The engine validates and
 * normalises the value once, writes it into the page payload, and prefixes every same-origin URL it emits exactly
 * once. External, `mailto:`, `tel:` and `#hash` links are never touched.
 */

export type BasePathResult =
  { readonly ok: true; readonly basePath: string } | { readonly ok: false; readonly message: string };

/** A scheme (`https:`, `mailto:`) or a protocol-relative URL: never prefixed, never a valid base path. */
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
/** Characters a base path may hold: unreserved path characters and `/` separators. */
const BASE_PATH_CHARS = /^[A-Za-z0-9._~/-]+$/;

/**
 * Normalises a base path to start and end with `/` (`sub`, `/sub` and `/sub/` all become `/sub/`; unset and `/`
 * stay `/`). A scheme, `//`, `..`, a query, a fragment, whitespace or a backslash is refused: the value is a
 * plain path prefix, never a URL.
 */
export function normalizeBasePath(value: unknown): BasePathResult {
  if (value === undefined || value === "/") return { ok: true, basePath: "/" };
  if (typeof value !== "string" || value.length === 0)
    return { ok: false, message: "basePath must be a path prefix such as /sub/" };
  if (
    SCHEME.test(value) ||
    value.includes("//") ||
    value.includes("..") ||
    value.includes("?") ||
    value.includes("#") ||
    value.includes("\\") ||
    /\s/.test(value) ||
    !BASE_PATH_CHARS.test(value)
  )
    return { ok: false, message: "basePath must be a plain path prefix with no scheme, query or fragment" };
  const trimmed = value.replace(/^\/+|\/+$/g, "");
  if (trimmed.length === 0) return { ok: true, basePath: "/" };
  if (trimmed.split("/").some((segment) => segment === "." || segment === ".."))
    return { ok: false, message: "basePath must not hold . or .. segments" };
  return { ok: true, basePath: `/${trimmed}/` };
}

/** True for a same-origin root-relative URL the engine may prefix (`/about`, `/_cms/...`), never `//host`. */
export function isRootRelative(url: string): boolean {
  return url.startsWith("/") && !url.startsWith("//");
}

/** Prefixes one root-relative URL with the base path, exactly once; anything else stays as written. */
export function prefixUrl(basePath: string, url: string): string {
  if (basePath === "/" || !isRootRelative(url)) return url;
  if (url === basePath.slice(0, -1) || url.startsWith(basePath)) return url;
  return basePath + url.slice(1);
}

/** Prefixes every candidate of a `srcset` value (`/a.png 1x, /b.png 2x`); descriptors stay as written. */
export function prefixSrcset(basePath: string, srcset: string): string {
  if (basePath === "/") return srcset;
  return srcset
    .split(",")
    .map((candidate) => {
      const trimmed = candidate.trim();
      if (trimmed.length === 0) return candidate;
      const [url, ...descriptor] = trimmed.split(/\s+/);
      return [prefixUrl(basePath, url!), ...descriptor].join(" ");
    })
    .join(", ");
}

/** Prefixes root-relative `url(...)` references in a CSS text (backgrounds, `@font-face`). */
export function prefixCssUrls(basePath: string, css: string): string {
  if (basePath === "/") return css;
  return css.replace(/url\(\s*(["']?)(\/[^"')\s]*)\1\s*\)/g, (match, quote: string, url: string) =>
    isRootRelative(url) ? `url(${quote}${prefixUrl(basePath, url)}${quote})` : match,
  );
}

const URL_ATTRIBUTES = ["href", "src", "action", "poster"] as const;

/**
 * Prefixes root-relative URL attributes and CSS `url()` references in rendered HTML. This is the last line for
 * URLs a component builds itself (a card link from a slug); URLs declared in the document are already prefixed in
 * the payload, and {@link prefixUrl} never prefixes twice, so the two passes agree.
 */
export function prefixHtmlUrls(basePath: string, html: string): string {
  if (basePath === "/") return html;
  let out = html;
  for (const attribute of URL_ATTRIBUTES)
    out = out.replace(
      new RegExp(`(\\s${attribute}=")(/[^"]*)(")`, "g"),
      (match, before: string, url: string, after: string) =>
        isRootRelative(url) ? `${before}${prefixUrl(basePath, url)}${after}` : match,
    );
  out = out.replace(
    /(\ssrcset=")([^"]*)(")/gi,
    (_match, before: string, value: string, after: string) => `${before}${prefixSrcset(basePath, value)}${after}`,
  );
  return prefixCssUrls(basePath, out);
}

/**
 * Deep-prefixes root-relative string values of a payload part (chrome, plan), so the server render and the
 * browser hydration read the same URLs. Keys that name identity rather than a URL (`route`, `bindingKey`) and
 * absolute public URLs (`baseUrl`, canonical) stay as written.
 */
const UNPREFIXED_KEYS: ReadonlySet<string> = new Set(["route", "bindingKey", "baseUrl", "canonical", "uiText"]);

export function prefixPayloadUrls<T>(basePath: string, value: T): T {
  if (basePath === "/") return value;
  if (typeof value === "string")
    return (isRootRelative(value) && !/\s/.test(value) ? prefixUrl(basePath, value) : value) as T;
  if (Array.isArray(value)) return value.map((entry) => prefixPayloadUrls(basePath, entry)) as T;
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value))
      out[key] = UNPREFIXED_KEYS.has(key) ? entry : prefixPayloadUrls(basePath, entry);
    return out as T;
  }
  return value;
}

/**
 * The inverse of {@link prefixPayloadUrls}: the payload part as the site document wrote it. The browser needs it to
 * name list items (by `href`, `src`, ...) the same way the server did before prefixing.
 */
export function unprefixPayloadUrls<T>(basePath: string, value: T): T {
  if (basePath === "/") return value;
  if (typeof value === "string")
    return (value.startsWith(basePath) && !/\s/.test(value) ? `/${value.slice(basePath.length)}` : value) as T;
  if (Array.isArray(value)) return value.map((entry) => unprefixPayloadUrls(basePath, entry)) as T;
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value))
      out[key] = UNPREFIXED_KEYS.has(key) ? entry : unprefixPayloadUrls(basePath, entry);
    return out as T;
  }
  return value;
}

/** Every same-origin URL a page emits: URL attributes, `srcset` candidates and CSS `url()` references. */
export function emittedUrls(html: string): string[] {
  const urls: string[] = [];
  for (const attribute of URL_ATTRIBUTES)
    for (const match of html.matchAll(new RegExp(`\\s${attribute}="([^"]*)"`, "g"))) urls.push(match[1]!);
  for (const match of html.matchAll(/\ssrcset="([^"]*)"/gi))
    for (const candidate of match[1]!.split(",")) {
      const url = candidate.trim().split(/\s+/)[0];
      if (url) urls.push(url);
    }
  for (const match of html.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)) urls.push(match[1]!);
  return urls;
}

/**
 * Engine-owned paths a release must contain for its pages to work: the runtime, data files, supplied assets and
 * the site icon. Author links and author image paths are the author's responsibility and are not checked here.
 */
export function isEnginePath(path: string): boolean {
  return path.startsWith("/_cms/") || path === "/icon.svg";
}

/**
 * Resolves the engine-owned URLs a release emits against the base path and names the ones with no file in the
 * release. A page whose runtime or data file would answer 404 under the prefix is refused, never shipped.
 */
export function danglingEngineUrls(
  basePath: string,
  pages: readonly string[],
  filePaths: ReadonlySet<string>,
): string[] {
  const dangling = new Set<string>();
  for (const html of pages)
    for (const url of emittedUrls(html)) {
      if (!isRootRelative(url)) continue;
      const path = url.split(/[?#]/)[0]!;
      if (basePath === "/") {
        if (isEnginePath(path) && !filePaths.has(path)) dangling.add(url);
        continue;
      }
      // Under a prefix the browser resolves the URL as written: an engine-owned path must start with the base path
      // exactly once, or it points outside the release (unprefixed) or at a doubled prefix.
      if (!path.startsWith(basePath)) {
        if (isEnginePath(path)) dangling.add(url);
        continue;
      }
      const releasePath = `/${path.slice(basePath.length)}`;
      const doubled = releasePath.startsWith(basePath) && isEnginePath(`/${releasePath.slice(basePath.length)}`);
      if (doubled || (isEnginePath(releasePath) && !filePaths.has(releasePath))) dangling.add(url);
    }
  return [...dangling].sort();
}
