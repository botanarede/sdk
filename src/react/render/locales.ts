/**
 * The document of one non-default locale: its translation is written with `applyText` before resolution, so no
 * component merges texts. Also sets the page locale on sections that format dates and prices and points links at the
 * locale's pages.
 */
import { localizeLinks } from "../../render/locale-links.js";
import type { SiteDocument, SiteLocale } from "../../schema/site-document.js";
import { applyText, extractText, type TextCatalogue } from "../../text/document.js";
import type { MissingText } from "../../contracts/render/render-problem.js";
import { compareRows, DEFAULT_SORT_LOCALE, type MenuRow } from "../components/menu-list.js";

type Obj = Record<string, unknown>;

const isObject = (value: unknown): value is Obj => value !== null && typeof value === "object" && !Array.isArray(value);

/** Calls `visit` for every section (`{ type, props }`), nested ones included. */
function eachSection(value: unknown, visit: (type: string, props: Obj) => void): void {
  if (Array.isArray(value)) {
    for (const entry of value) eachSection(entry, visit);
  } else if (isObject(value)) {
    if (typeof value.type === "string" && isObject(value.props)) visit(value.type, value.props);
    for (const entry of Object.values(value)) eachSection(entry, visit);
  }
}

/** The locale a menu list sorts by, as the component reads it from the section's props. */
const sortLocaleOf = (props: Obj): string | undefined => (props.sortLocale ?? props.locale) as string | undefined;

/**
 * Rows of an inline menu list without `order` sort by name, so translated names would move them: give every row the
 * rank it has in the default locale.
 */
function keepRowOrder(type: string, props: Obj): void {
  if (type !== "MenuList" || !Array.isArray(props.items)) return;
  const rows = props.items.filter(isObject) as unknown as MenuRow[];
  [...rows]
    .sort((a, b) => compareRows(a, b, sortLocaleOf(props)))
    .forEach((row, rank) => {
      row.order = rank;
    });
}

/** Sections that name no locale take the page's for dates and prices. Forms already receive the page locale. */
function inheritLocale(code: string) {
  return (type: string, props: Obj): void => {
    if (type === "EventGrid") props.locale ??= code;
    else if (type === "MenuList" && props.locale === undefined) {
      // Row order stays that of the default locale: what the section sorts by before it takes the page's locale.
      props.sortLocale = sortLocaleOf(props) ?? DEFAULT_SORT_LOCALE;
      props.locale = code;
    } else if (type === "ItemShowcase" && isObject(props.valueFormat)) props.valueFormat.locale ??= code;
  };
}

export interface LocalizedDocument {
  readonly document: SiteDocument;
  /** The locale's texts, keyed from the links as written, so every locale has the same keys. */
  readonly texts: TextCatalogue;
  /** Keys of the default locale's catalogue that the translation does not give (switcher labels aside). */
  readonly missing: readonly MissingText[];
}

export function localizeDocument(source: SiteDocument, locale: SiteLocale): LocalizedDocument {
  const { code } = locale;
  const translation: TextCatalogue = Object.fromEntries(
    Object.entries(source.translations?.[code] ?? {}).filter(([, value]) => value !== ""),
  );
  const missing = Object.keys(extractText(source))
    .filter((key) => !Object.hasOwn(translation, key) && !key.startsWith("site.locales["))
    .map((key) => ({ locale: code, key }));

  const ordered = structuredClone(source);
  eachSection(ordered.tenant.pages, keepRowOrder);
  const applied = applyText(ordered, translation);
  // The translation passed the schema with the document, so this cannot fail; the source texts are the fallback.
  const document = applied.ok ? applied.document : ordered;
  const texts = extractText(document);
  eachSection(document.tenant.pages, inheritLocale(code));

  const routes = new Set(document.tenant.pages.map((page) => page.route));
  const { site, tenant } = document;
  return {
    document: {
      ...document,
      site: {
        ...site,
        locale: code,
        nav: localizeLinks(site.nav, code, routes),
        menuLinks: localizeLinks(site.menuLinks, code, routes),
        ...(site.footer ? { footer: localizeLinks(site.footer, code, routes) } : {}),
      },
      tenant: {
        ...tenant,
        pages: tenant.pages.map((page) => ({
          ...page,
          sections: page.sections.map((section) => ({
            ...section,
            props: localizeLinks(section.props, code, routes),
          })),
        })),
      },
    },
    texts,
    missing,
  };
}
