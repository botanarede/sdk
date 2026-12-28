/**
 * Release checks of a site document (from the earlier static export script). Same rules and messages as that
 * export script.
 * They run on the raw document because `site.redirects` is not part of `SiteSettingsSchema`. Pure: no `Buffer`.
 */
import { fromBase64 } from "./hash.js";
import { localePath } from "./locale-links.js";

export const SAFE_ROUTE_PATTERN = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/;
const RESERVED_FIRST_SEGMENTS = new Set(["api", "404", "index", "robots-txt", "sitemap-xml"]);

const LOGO_DATA_URI = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_LOGO_BYTES = 200 * 1024;

function isSet(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function logoBytesMatch(type: string, bytes: Uint8Array): boolean {
  const starts = (signature: number[], offset = 0) =>
    bytes.length >= offset + signature.length && signature.every((value, index) => bytes[offset + index] === value);
  if (type === "png") return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (type === "jpeg") return starts([0xff, 0xd8, 0xff]);
  return starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8);
}

type Doc = { site?: Record<string, unknown>; tenant?: { pages?: unknown } } | null | undefined;

/**
 * The rules a `logo-only` document breaks, as fixed rule names (never a value). Empty = valid.
 * shortcut: the logo is inlined in every page (capped at 200 KiB); switch to a digest-named release file when approved
 * assets are copied into releases.
 */
export function logoOnlyProblems(doc: unknown): string[] {
  const problems: string[] = [];
  const d = doc as Doc;
  const site = (d && typeof d === "object" ? (d.site ?? {}) : {}) as Record<string, unknown>;
  const pages = (Array.isArray(d?.tenant?.pages) ? d!.tenant!.pages : []) as Array<Record<string, unknown> | null>;
  if (pages.length !== 1 || pages[0]?.route !== "/") problems.push("logo-only: one page with route /");
  if (pages.some((page) => isSet(page?.sections))) problems.push("logo-only: no sections");
  for (const key of ["nav", "menuLinks", "footer", "tagManager", "redirects", "image"]) {
    if (isSet(site[key])) problems.push(`logo-only: no site.${key}`);
  }
  if (pages.some((page) => isSet((page?.seo as Record<string, unknown> | undefined)?.image)))
    problems.push("logo-only: no page seo.image");

  const logo = site.logo as { url?: unknown; alt?: unknown } | undefined;
  const url = logo?.url;
  const match = typeof url === "string" ? LOGO_DATA_URI.exec(url) : null;
  if (!match || typeof url !== "string") {
    problems.push("logo-only: site.logo must be an embedded png, jpeg or webp");
  } else {
    const bytes = fromBase64(url.slice(url.indexOf(",") + 1)) ?? new Uint8Array();
    if (bytes.length > MAX_LOGO_BYTES) problems.push("logo-only: site.logo is over 200 KiB");
    else if (bytes.length === 0 || !logoBytesMatch(match[1]!, bytes))
      problems.push("logo-only: site.logo bytes do not match its type");
  }
  if (typeof logo?.alt !== "string" || logo.alt.trim().length === 0) problems.push("logo-only: site.logo.alt is empty");
  return problems;
}

export interface ExportProblem {
  readonly kind:
    | "tenant_mismatch"
    | "unsafe_route"
    | "reserved_route"
    | "duplicate_route"
    | "missing_root"
    | "missing_base_url"
    | "invalid_redirect"
    | "invalid_document";
  readonly message: string;
}

/** Validates a raw site document against `tenantId`: routes safe, unique and rooted, `site.baseUrl`, redirects. */
export function checkExportConfig(doc: unknown, tenantId: string): ExportProblem[] {
  const problems: ExportProblem[] = [];
  const routes: string[] = [];
  if (!doc || typeof doc !== "object")
    return [{ kind: "invalid_document", message: "Config document must be a JSON object" }];
  const { site, tenant } = doc as Record<string, unknown>;

  if (!tenant || typeof tenant !== "object") {
    problems.push({ kind: "invalid_document", message: "Config document missing tenant" });
  } else {
    const t = tenant as Record<string, unknown>;
    if (t.tenantId !== tenantId)
      problems.push({ kind: "tenant_mismatch", message: "tenant.tenantId must match the release tenant" });
    const pages = t.pages;
    if (!Array.isArray(pages)) {
      problems.push({ kind: "invalid_document", message: "tenant.pages must be an array" });
    } else {
      let hasRoot = false;
      for (const page of pages) {
        const route = page && typeof page === "object" ? (page as Record<string, unknown>).route : undefined;
        if (typeof route !== "string") {
          problems.push({ kind: "invalid_document", message: "Every page must have a route string" });
          continue;
        }
        if (route === "/") hasRoot = true;
        if (!SAFE_ROUTE_PATTERN.test(route)) {
          problems.push({ kind: "unsafe_route", message: `Route is not safe: ${route}` });
        } else {
          const first = route.split("/")[1];
          if (first && RESERVED_FIRST_SEGMENTS.has(first))
            problems.push({ kind: "reserved_route", message: `Route first segment is reserved: ${route}` });
        }
        if (routes.includes(route)) problems.push({ kind: "duplicate_route", message: `Duplicate route: ${route}` });
        else routes.push(route);
      }
      if (!hasRoot) problems.push({ kind: "missing_root", message: "No page with route /" });
    }
  }

  if (!site || typeof site !== "object") {
    problems.push({ kind: "invalid_document", message: "Config document missing site" });
  } else {
    const s = site as Record<string, unknown>;
    let url: URL | null;
    try {
      url = typeof s.baseUrl === "string" && s.baseUrl ? new URL(s.baseUrl) : null;
    } catch {
      url = null;
    }
    if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) {
      problems.push({ kind: "missing_base_url", message: "site.baseUrl is required for a static release" });
    }
    for (const message of checkRedirects(s.redirects, routes, localeCodes(s.locales).slice(1)))
      problems.push({ kind: "invalid_redirect", message });
  }
  return problems;
}

/** The codes of a raw `site.locales`, malformed entries left out (the schema refuses them). */
function localeCodes(locales: unknown): string[] {
  if (!Array.isArray(locales)) return [];
  return locales.flatMap((entry) => {
    const code = (entry as { code?: unknown } | null)?.code;
    return typeof code === "string" ? [code] : [];
  });
}

const MAX_REDIRECTS = 200;
// shortcut: self-imposed cap, as in the export script; raise it when a legacy site needs more.

const SAFE_LEGACY_PATH_RE = /^\/[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*$/;
const REDIRECT_RESERVED_FIRST = new Set(["api", "_next", "__", "_cms"]);

/** Validates `site.redirects` (`[{ from, to }]`, 301): safe legacy `from`, not a served path, `to` a configured route. */
export function checkRedirects(
  redirects: unknown,
  routes: readonly string[],
  locales: readonly string[] = [],
): string[] {
  if (redirects == null) return [];
  const problems: string[] = [];
  if (!Array.isArray(redirects)) return ["site.redirects must be an array"];
  if (redirects.length > MAX_REDIRECTS) return [`site.redirects exceeds MAX_REDIRECTS (${MAX_REDIRECTS})`];

  const servedPaths = new Set([
    "/404",
    "/404.html",
    "/robots.txt",
    "/sitemap.xml",
    "/cms-build.json",
    "/cms-release.json",
  ]);
  for (const r of routes) {
    if (r === "/") {
      servedPaths.add("/index");
      servedPaths.add("/index.html");
    } else {
      servedPaths.add(r);
      servedPaths.add(`${r}.html`);
    }
  }
  for (const code of locales)
    for (const r of routes) {
      const path = localePath(code, r);
      servedPaths.add(path);
      servedPaths.add(r === "/" ? `${path}/index.html` : `${path}.html`);
      if (r === "/") servedPaths.add(`${path}/index`);
    }
  const seenFrom = new Set<string>();
  for (let i = 0; i < redirects.length; i++) {
    const entry: unknown = redirects[i];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      if (!("from" in Object(entry))) problems.push(`site.redirects[${i}]: missing key from`);
      if (!("to" in Object(entry))) problems.push(`site.redirects[${i}]: missing key to`);
      continue;
    }
    const entryObj = entry as Record<string, unknown>;
    for (const key of Object.keys(entryObj))
      if (key !== "from" && key !== "to") problems.push(`site.redirects[${i}]: unknown key ${key}`);
    if (!("from" in entryObj)) problems.push(`site.redirects[${i}]: missing key from`);
    if (!("to" in entryObj)) problems.push(`site.redirects[${i}]: missing key to`);
    const { from, to } = entryObj;
    if (typeof from !== "string") {
      problems.push(`site.redirects[${i}]: from must be a string`);
      continue;
    }
    const segments = from.split("/").slice(1);
    const isSafePath =
      SAFE_LEGACY_PATH_RE.test(from) && from.length <= 256 && !segments.some((seg) => seg === "." || seg === "..");
    if (!isSafePath) {
      problems.push(`site.redirects[${i}]: from is not a safe legacy path`);
    } else {
      if (REDIRECT_RESERVED_FIRST.has(segments[0]!))
        problems.push(`site.redirects[${i}]: from uses reserved first segment`);
      if (servedPaths.has(from)) problems.push(`site.redirects[${i}]: from is a served path`);
      if (seenFrom.has(from)) problems.push(`site.redirects[${i}]: duplicate from`);
      else seenFrom.add(from);
    }
    if (typeof to !== "string") {
      problems.push(`site.redirects[${i}]: to must be a string`);
      continue;
    }
    if (!routes.includes(to)) problems.push(`site.redirects[${i}]: to is not a configured route`);
  }
  return problems;
}

/** Redirects of a raw document that passed {@link checkRedirects}. */
export function redirectsOf(doc: unknown): Array<{ from: string; to: string }> {
  const list = ((doc as { site?: { redirects?: unknown } } | null)?.site?.redirects ?? []) as Array<{
    from: string;
    to: string;
  }>;
  return Array.isArray(list) ? list.map(({ from, to }) => ({ from, to })) : [];
}
