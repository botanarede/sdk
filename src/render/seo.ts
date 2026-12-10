/**
 * Search and sharing output of a rendered release (same rules as the page metadata schema).
 * Pure: built only from the site document and the origin. The head tags are written in the order and form the reference
 * export writes them for the same metadata, so the parity mode compares them equal.
 */
import { createElement, Fragment, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Page } from "../schema/tenant-config.js";
import type { SiteDocument } from "../schema/site-document.js";

/** The public origin, without a trailing slash. */
export function originOf(document: SiteDocument): string {
  return (document.site.baseUrl ?? "").replace(/\/+$/, "");
}

const absolute = (url: string, origin: string): string => new URL(url, `${origin}/`).toString();

/** Head tags every page starts with. */
const BASE_TAGS = (): ReactElement[] => [
  createElement("meta", { key: "charset", charSet: "utf-8" }),
  createElement("meta", { key: "viewport", name: "viewport", content: "width=device-width, initial-scale=1" }),
];

const ICON = (): ReactElement => createElement("link", { key: "icon", rel: "icon", href: "/icon.svg" });

/** The metadata tags of `page`: page values first, site defaults otherwise. */
export function pageHeadTags(document: SiteDocument, page: Page): string {
  const { site } = document;
  const origin = originOf(document);
  const seo = page.seo;
  const description = seo?.description ?? site.description;
  const keywords = seo?.keywords ?? site.keywords;
  const image = seo?.image ?? site.image;
  const canonical = absolute(page.route, origin);
  const title = page.route === "/" ? site.title : `${page.title} | ${site.title}`;
  const imageUrl = image ? absolute(image.url, origin) : undefined;
  const meta = (key: string, attrs: Record<string, string>) => createElement("meta", { key, ...attrs });
  const tags: Array<ReactElement | null> = [
    ...BASE_TAGS(),
    createElement("title", { key: "title" }, title),
    description !== undefined ? meta("description", { name: "description", content: description }) : null,
    keywords.length > 0 ? meta("keywords", { name: "keywords", content: keywords.join(",") }) : null,
    seo?.noindex ? meta("robots", { name: "robots", content: "noindex, nofollow" }) : null,
    createElement("link", { key: "canonical", rel: "canonical", href: canonical }),
    meta("og:title", { property: "og:title", content: title }),
    description !== undefined ? meta("og:description", { property: "og:description", content: description }) : null,
    meta("og:url", { property: "og:url", content: canonical }),
    meta("og:site_name", { property: "og:site_name", content: site.title }),
    meta("og:locale", { property: "og:locale", content: site.locale.replace("-", "_") }),
    imageUrl ? meta("og:image", { property: "og:image", content: imageUrl }) : null,
    image && image.alt ? meta("og:image:alt", { property: "og:image:alt", content: image.alt }) : null,
    meta("og:type", { property: "og:type", content: "website" }),
    meta("twitter:card", { name: "twitter:card", content: imageUrl ? "summary_large_image" : "summary" }),
    meta("twitter:title", { name: "twitter:title", content: title }),
    description !== undefined
      ? meta("twitter:description", { name: "twitter:description", content: description })
      : null,
    imageUrl ? meta("twitter:image", { name: "twitter:image", content: imageUrl }) : null,
    image && image.alt ? meta("twitter:image:alt", { name: "twitter:image:alt", content: image.alt }) : null,
    ICON(),
  ];
  return renderToStaticMarkup(createElement(Fragment, null, ...tags.filter((tag) => tag !== null)));
}

/** The metadata tags of the not-found page. */
export function notFoundHeadTags(): string {
  return renderToStaticMarkup(
    createElement(
      Fragment,
      null,
      ...BASE_TAGS(),
      createElement("meta", { key: "robots", name: "robots", content: "noindex, nofollow" }),
      ICON(),
    ),
  );
}

/** Structured data of `page`: site-wide objects, the page's own, and its breadcrumb. */
export function jsonLdBlocks(document: SiteDocument, page: Page): Record<string, unknown>[] {
  const origin = originOf(document);
  const crumbs = [
    { name: document.site.title, route: "/" },
    ...(page.route === "/" ? [] : [{ name: page.title, route: page.route }]),
  ];
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absolute(crumb.route, origin),
    })),
  };
  return [...document.site.jsonLd, ...(page.seo?.jsonLd ?? []), breadcrumb];
}

/** JSON for an inline `<script>`: `<` is escaped so data can never close the tag. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

const indexable = (document: SiteDocument): Page[] => document.tenant.pages.filter((p) => !p.seo?.noindex);

const xmlEscape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** `sitemap.xml`: every page that is not `noindex`. */
export function sitemapXml(document: SiteDocument): string {
  const origin = originOf(document);
  const urls = indexable(document).map((p) => `  <url><loc>${xmlEscape(absolute(p.route, origin))}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/** `robots.txt`: `noindex` pages and declared private paths are disallowed; points at the sitemap. */
export function robotsTxt(document: SiteDocument): string {
  const { site, tenant } = document;
  const disallow = [
    ...new Set([...tenant.pages.filter((p) => p.seo?.noindex).map((p) => p.route), ...site.robotsDisallow]),
  ];
  const extra = site.robotsExtra.length > 0 ? [...site.robotsExtra, ""] : [];
  const lines = [
    "User-agent: *",
    "Allow: /",
    ...disallow.map((path) => `Disallow: ${path}`),
    "",
    ...extra,
    `Sitemap: ${originOf(document)}/sitemap.xml`,
  ];
  return `${lines.join("\n")}\n`;
}

/**
 * Inline tag manager bootstrap. `dataLayer` always exists (the site pushes its own events there); the container script
 * loads only when the caller gives its `loaderUrl` (the container id is appended URL-encoded), so previews and tests
 * send no tracking traffic. The engine names no loader origin.
 */
export function gtmBootstrap(gtmId: string | undefined, loaderUrl?: string): string {
  const init = "window.dataLayer=window.dataLayer||[];";
  if (!gtmId) return init;
  const start = `window.dataLayer.push({"gtm.start":Date.now(),event:"gtm.js",container:${JSON.stringify(gtmId)}});`;
  const loader = loaderUrl
    ? `(function(){var s=document.createElement("script");s.async=true;s.src=${JSON.stringify(loaderUrl)}+${JSON.stringify(encodeURIComponent(gtmId))};document.head.appendChild(s);})();`
    : "";
  return init + start + loader;
}
