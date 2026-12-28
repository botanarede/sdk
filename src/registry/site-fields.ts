/**
 * Text annotation of the site document: the site settings and each page's own texts, keyed by document path like a
 * contract's `fields`. Section props are annotated by their component contracts.
 */
import type { FieldAnnotation } from "./component-contract.js";
import { SiteFooterContract } from "./contracts/site-footer.js";

const TEXT: FieldAnnotation = Object.freeze({ kind: "text", layer: "content" });

const SITE_PATHS = [
  "site.title",
  "site.description",
  "site.nav[].label",
  "site.menuLinks[].label",
  "site.menuLabel",
  "site.closeLabel",
  "site.notFound.title",
  "site.notFound.message",
  "site.notFound.homeLabel",
  "site.logo.alt",
  "site.image.alt",
  "site.locales[].label",
  "tenant.pages[].title",
  "tenant.pages[].seo.description",
  "tenant.pages[].seo.image.alt",
];

/** `site.footer.*` comes from the footer contract's annotation, so the footer texts have one source. */
const FOOTER_PATHS = Object.entries(SiteFooterContract.fields ?? {})
  .filter(([, annotation]) => annotation.kind === "text" && annotation.layer === "content")
  .map(([path]) => `site.footer.${path}`);

export const SITE_TEXT_FIELDS: Readonly<Record<string, FieldAnnotation>> = Object.freeze(
  Object.fromEntries([...SITE_PATHS, ...FOOTER_PATHS].map((path) => [path, TEXT])),
);
