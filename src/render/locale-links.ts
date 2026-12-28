/**
 * Links of a page in a non-default locale: a link to a page route points to the same page under `/<code>`. Only string
 * values under a key ending in `href` are links; other URLs and texts stay as written.
 */

const LINK_KEY = /href$/i;

/** The path of `route` in the locale `code`. */
export function localePath(code: string, route: string): string {
  return route === "/" ? `/${code}` : `/${code}${route}`;
}

function mapLinks<T>(value: T, map: (href: string) => string): T {
  if (Array.isArray(value)) return value.map((entry) => mapLinks(entry, map)) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      typeof entry === "string" && LINK_KEY.test(key) ? map(entry) : mapLinks(entry, map),
    ]),
  ) as T;
}

/** Splits a link into its path and its `?query#hash` tail. */
function split(href: string): [string, string] {
  const at = href.search(/[?#]/);
  return at < 0 ? [href, ""] : [href.slice(0, at), href.slice(at)];
}

/** Points every link to one of `routes` at the same page in the locale `code`. */
export function localizeLinks<T>(value: T, code: string, routes: ReadonlySet<string>): T {
  return mapLinks(value, (href) => {
    const [path, tail] = split(href);
    return routes.has(path) ? localePath(code, path) + tail : href;
  });
}

/** The inverse of {@link localizeLinks}: the links as the site document wrote them, so list items keep their keys. */
export function delocalizeLinks<T>(value: T, code: string): T {
  const prefix = `/${code}`;
  return mapLinks(value, (href) => {
    const [path, tail] = split(href);
    if (path === prefix) return `/${tail}`;
    return path.startsWith(`${prefix}/`) ? path.slice(prefix.length) + tail : href;
  });
}
