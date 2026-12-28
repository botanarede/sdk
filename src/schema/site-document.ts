/**
 * The site document: one tenant's site settings plus its tenant configuration
 * (pages, layouts, sections, theme selection). It refers to component primitives only by registry key and to
 * behaviours only by declaration name; collections, declarations and the registry stay where they are.
 *
 * Lives in the package so the platform API validates a write with the same schema the site reads it with.
 * File shape of the operator's private file and of the stored document: `{ "site": SiteSettings, "tenant": TenantConfiguration }`.
 */
import { z } from "zod";
import { isPlainCssValue } from "../core/css-value.js";
import { DEFAULT_TEXT_CATALOGUE, type TextKey } from "../text/index.js";
import { RESERVED_FIRST_SEGMENTS } from "./reserved-segments.js";
import { SURFACE_NAMES, TenantConfigurationSchema } from "./tenant-config.js";
import { TEXT_LOCALE_PATTERN, TextCatalogueSchema } from "./text-catalogue.js";

// ---------------------------------------------------------------------------
// Theme tokens: fonts, page background and section surfaces. Each field is an optional token the render engine
// emits as CSS variables; absent means nothing is emitted. Values are checked for a closed syntax so none can close
// a rule or a tag. These are consistency checks of the document shape, not a security control: the platform decides
// who may change the theme and supplies the asset files.
// ---------------------------------------------------------------------------

/** A content-addressed release asset path: `/_cms/assets/<sha256>.<ext>` (the engine `assets` input). */
export const ASSET_PATH_PATTERN = /^\/_cms\/assets\/([a-f0-9]{64})\.(woff2|png|jpg|webp)$/;
const FONT_ASSET_PATH = /^\/_cms\/assets\/[a-f0-9]{64}\.woff2$/;
const IMAGE_ASSET_PATH = /^\/_cms\/assets\/[a-f0-9]{64}\.(?:png|jpg|webp)$/;
/** An `https:` URL with no space, quote, parenthesis, `;`, `{`, `}`, `<`, `>` or backslash. */
const HTTPS_URL = /^https:\/\/[^\s"'`()<>;{}\\]{1,2000}$/;
const FAMILY_NAME = /^[A-Za-z0-9 _-]{1,64}$/;
/** Generic font families a stack may end with. */
export const GENERIC_FONT_FAMILIES = ["serif", "sans-serif", "monospace", "cursive", "system-ui"] as const;
const GENERIC_FAMILY = new Set<string>(GENERIC_FONT_FAMILIES);
/** A plain CSS value (colour): no quote, `;`, braces, angle brackets or backslash, and no `url(`. */
const CSS_VALUE = z.string().refine(isPlainCssValue, "Not a plain CSS value");

const FontFaceSchema = z
  .object({
    family: z.string().regex(FAMILY_NAME),
    /** A WOFF2 release asset path. */
    src: z.string().regex(FONT_ASSET_PATH),
    /** `100`–`900`, or a `"<min> <max>"` range. The engine defaults to `400`. */
    weight: z
      .string()
      .regex(/^[1-9]00(?: [1-9]00)?$/)
      .optional(),
    /** The engine defaults to `normal`. */
    style: z.enum(["normal", "italic"]).optional(),
  })
  .strict();

/** Family names in order; a generic family may only be last. */
export const FontStackSchema = z
  .array(z.string().regex(FAMILY_NAME))
  .min(1)
  .max(8)
  .refine((stack) => stack.every((name, index) => !GENERIC_FAMILY.has(name) || index === stack.length - 1), {
    message: "A generic font family must be last",
  });

const BackgroundSchema = z
  .object({
    /** A release asset path (png, jpg, webp) or an `https:` URL. */
    image: z.union([z.string().regex(IMAGE_ASSET_PATH), z.string().regex(HTTPS_URL)]),
    size: z.enum(["cover", "contain", "auto"]).optional(),
    repeat: z.enum(["no-repeat", "repeat", "repeat-x", "repeat-y"]).optional(),
    attachment: z.enum(["scroll", "fixed"]).optional(),
    position: z
      .enum(["center", "top", "bottom", "left", "right", "top left", "top right", "bottom left", "bottom right"])
      .optional(),
  })
  .strict();

/** Cap on `pageBackgrounds` entries (owner decision 2026-12-16). */
const MAX_PAGE_BACKGROUNDS = 32;

/** Ordered hero title size names: the 56px `lg2` step sits between `lg` and `xl`. */
export const HERO_TITLE_SIZE_VALUES = ["md", "lg", "lg2", "xl"] as const;
/** Section heading size names, including the fixed 64px panel step. */
export const HEADING_SIZE_VALUES = ["md", "lg", "xl", "2xl"] as const;
export type HeroTitleSize = (typeof HERO_TITLE_SIZE_VALUES)[number];
export type HeadingSize = (typeof HEADING_SIZE_VALUES)[number];

/** The colours one surface sets, keyed like the SDK colour tokens. Omitted keys keep the page's value. */
export const SURFACE_COLOR_KEYS = [
  "bg",
  "surface",
  "border",
  "text",
  "textMuted",
  "accent",
  "accentHover",
  "accentContrast",
  "accent2",
  "accent2Contrast",
  "navActive",
  "heading",
  "danger",
] as const;
/** Font family tokens: they address `theme.fonts.heading` and `theme.fonts.body`, not `colors`. */
export const FONT_TOKEN_NAMES = ["fontHeading", "fontBody"] as const;
/** The closed token-name list: the colour tokens, then the font family tokens. */
export const THEME_TOKEN_NAMES = [...SURFACE_COLOR_KEYS, ...FONT_TOKEN_NAMES] as const;
const SurfaceColorsSchema = z
  .object({
    ...(Object.fromEntries(SURFACE_COLOR_KEYS.map((key) => [key, CSS_VALUE.optional()])) as {
      [K in (typeof SURFACE_COLOR_KEYS)[number]]: z.ZodOptional<typeof CSS_VALUE>;
    }),
    /** Heading size inside this surface; it overrides the site-wide heading size only for this surface. */
    headingSize: z.enum(HEADING_SIZE_VALUES).optional(),
  })
  .strict();

/** The header adds a closed logo size and menu position to the surface; the SDK emits the CSS, never a document value. */
const HeaderSchema = z
  .object({
    surface: z.enum(SURFACE_NAMES).optional(),
    /** Logo height: `sm` 3rem (the default), `md` 5rem, `lg` 8rem. */
    logoSize: z.enum(["sm", "md", "lg"]).optional(),
    /** The menu at the `end` of the header (the default) or `center`d. */
    nav: z.enum(["end", "center"]).optional(),
    /** The menu vertically `center`ed (the default) or on the header's `bottom` line. */
    navAlign: z.enum(["center", "bottom"]).optional(),
    /** The narrow-screen menu button shows its text (the default) or a hamburger icon with the same accessible name. */
    menuButton: z.enum(["text", "icon"]).optional(),
  })
  .strict();

/** The footer adds a closed layout choice to its surface. */
const FooterSchema = z
  .object({
    surface: z.enum(SURFACE_NAMES).optional(),
    /** `columns` is today's flow; `three` groups hours, links+social and location, with about under a divider. */
    layout: z.enum(["columns", "three"]).optional(),
  })
  .strict();

/** The hero carousel's title colour and size, arrow style and box: closed sizes and styles, the colour is a plain CSS value. */
const HeroSchema = z
  .object({
    /** The overlay title's colour. The title keeps white without it. */
    titleColor: CSS_VALUE.optional(),
    /** Title size: `md` 2.5rem (the default), `lg` 3.25rem, `lg2` 3.5rem, `xl` 4rem. */
    titleSize: z.enum(HERO_TITLE_SIZE_VALUES).optional(),
    /** Mobile title size at or below 768px; the desktop `titleSize` stays in place above the breakpoint. */
    titleSizeMobile: z.enum(HERO_TITLE_SIZE_VALUES).optional(),
    /** Previous and next buttons: `dark` circles with a white chevron (the default) or `light` circles with a dark one. */
    arrows: z.enum(["dark", "light"]).optional(),
    /** `full` (the default) is the full-width carousel; `contained` centres it in a box with rounded corners and space around it. */
    layout: z.enum(["full", "contained"]).optional(),
    /** The contained box's width in px (960 to 1600), kept 1rem from each screen edge. Read only with `layout: "contained"`; 1200 without it. */
    width: z.number().int().min(960).max(1600).optional(),
    /** The contained box's corner radius: `none` 0, `sm` 0.5rem, `md` 1rem. Read only with `layout: "contained"`; `sm` without it. */
    radius: z.enum(["none", "sm", "md"]).optional(),
  })
  .strict();

/** Page layout tokens: closed choices the engine maps to fixed CSS, never a CSS value from the document. */
const LayoutSchema = z
  .object({
    /** The page content column width in px (960 to 1600); the header and footer stay full width. Absent: no column. */
    contentWidth: z.number().int().min(960).max(1600).optional(),
    /** Section block padding: `md` 2rem (today's inline value), `lg` 4rem, 2.5rem below the 768px breakpoint. */
    sectionSpacing: z.enum(["md", "lg"]).optional(),
    /** Gap between consecutive top-level blocks of `<main>`: `none` 0, `sm` 1.75rem, `lg` 4rem. */
    sectionGap: z.enum(["none", "sm", "lg"]).optional(),
    /** Gap after the top-level block containing the hero: `none` 0, `sm` 1.75rem, `lg` 4rem. The larger gap wins. */
    heroGap: z.enum(["none", "sm", "lg"]).optional(),
  })
  .strict();

/** Section heading size: a closed step the engine maps to fixed CSS. Absent: the inline 1.5rem stays. */
const HeadingsSchema = z
  .object({
    /** `md` 1.5rem, `lg` 2.5rem, responsive `xl`, and fixed 4rem `2xl` with a 3rem floor at 700px. */
    size: z.enum(HEADING_SIZE_VALUES).optional(),
  })
  .strict();

/** Text-link colour and underline, scoped to anchors that use the shared text-link inline style. */
const LinksSchema = z
  .object({
    /** Colour from a named colour token, so the link follows the surface it sits on. */
    color: z.enum(["accent", "accent2", "text"]).optional(),
    /** `none`, underline on hover/focus, or `always`. */
    underline: z.enum(["none", "hover", "always"]).optional(),
  })
  .strict();

export const ThemeSchema = z
  .object({
    /** `@font-face` rules for supplied WOFF2 assets. */
    fontFaces: z.array(FontFaceSchema).max(16).optional(),
    /** Heading and body stacks: family names from `fontFaces`, then a generic family. */
    fonts: z.object({ heading: FontStackSchema.optional(), body: FontStackSchema.optional() }).strict().optional(),
    /** Page background image; `colors.bg` stays the fallback colour. */
    background: BackgroundSchema.optional(),
    /**
     * Background per page, keyed by page `id` (the engine checks each key against the document's pages). A page with
     * an entry uses it instead of `background`; there is no "no background" value. At most 32 entries.
     */
    pageBackgrounds: z
      .record(z.string().min(1), BackgroundSchema)
      .refine((entries) => Object.keys(entries).length <= MAX_PAGE_BACKGROUNDS, {
        message: `At most ${MAX_PAGE_BACKGROUNDS} page backgrounds`,
      })
      .optional(),
    /** Colours per surface name; a section's `surface` picks one. */
    surfaces: z.partialRecord(z.enum(SURFACE_NAMES), SurfaceColorsSchema).optional(),
    /** The site header's surface (one of the surfaces the theme defines) and its layout (closed choices, no CSS value). */
    header: HeaderSchema.optional(),
    /** The site footer's surface and layout. */
    footer: FooterSchema.optional(),
    /** The hero carousel's title colour and size and arrow style. Absent: the carousel looks as before. */
    hero: HeroSchema.optional(),
    /** The page content column: sections sit in a centred column of `contentWidth` px. Absent: sections use the full width. */
    layout: LayoutSchema.optional(),
    /** Section heading size (`md`, `lg`, `xl`); absent keeps the component's inline size. */
    headings: HeadingsSchema.optional(),
    /** Text-link colour and underline; absent keeps the component's inline link style. */
    links: LinksSchema.optional(),
    /** Motion preset: `standard` switches on the SDK's short transitions and focus ring; `none` or absent emits nothing. */
    motion: z.enum(["none", "standard"]).optional(),
  })
  .strict();

export type Theme = z.infer<typeof ThemeSchema>;

/**
 * `token`: a change is fully carried by `/_cms/theme.css`; `structural`: the change also changes page markup.
 * This is release metadata, not authorization: the platform still decides who may set a theme value.
 */
export type ThemeFieldClass = "token" | "structural";

/** Every field of the theme contract has exactly one release class. */
export type ThemeField = keyof Theme;

/**
 * The frozen classification of every theme contract field. A field added to {@link ThemeSchema} without an entry
 * here fails the type check (and `tests/contract/theme-schema.test.ts`).
 */
export const THEME_FIELD_CLASSES: Readonly<Record<ThemeField, ThemeFieldClass>> = Object.freeze({
  fontFaces: "token",
  fonts: "token",
  background: "token",
  pageBackgrounds: "token",
  surfaces: "token",
  header: "structural",
  footer: "structural",
  hero: "token",
  layout: "token",
  headings: "token",
  links: "token",
  motion: "structural",
});

/** A generic safe token: it is placed in an inline script and in a URL query, so only these characters are allowed. */
export const TAG_CONTAINER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

const canonicalLocale = (code: string): string => {
  try {
    return Intl.getCanonicalLocales(code)[0] ?? code;
  } catch {
    return code;
  }
};

/** One locale of the site. `label` is the language switcher text (default: the code). */
const SiteLocaleSchema = z
  .object({
    code: z.string().overwrite(canonicalLocale).regex(TEXT_LOCALE_PATTERN, "Not a BCP 47 language tag"),
    dir: z.enum(["ltr", "rtl"]).optional(),
    label: z.string().optional(),
  })
  .strict();

export type SiteLocale = z.infer<typeof SiteLocaleSchema>;

export const SiteSettingsSchema = z.object({
  /** `lang` of the document and the locale used for dates. */
  locale: z.string().default("en"),
  timeZone: z.string().default("UTC"),
  /**
   * The locales of the site; the first is the default and equals `locale`. With two or more, every other locale is
   * served under `/<code>`. Absent: one locale.
   */
  locales: z
    .array(SiteLocaleSchema)
    .min(1)
    .refine((list) => new Set(list.map((entry) => entry.code)).size === list.length, "Duplicate locale code")
    .optional(),
  /** Replacements of the SDK's built-in `ui.*` strings in the default locale. */
  uiText: z
    .partialRecord(z.enum(Object.keys(DEFAULT_TEXT_CATALOGUE) as [TextKey, ...TextKey[]]), z.string())
    .optional(),
  /** Site title shown in the header and as the title suffix. */
  title: z.string(),
  /**
   * A host mapped to this tenant, used to address the API when there is no
   * visitor request (prerendering). Defaults to `<tenantId>.<SITE_BASE_DOMAIN>`,
   * the host the platform maps on tenant creation.
   */
  host: z
    .string()
    .regex(/^[a-z0-9.-]+$/)
    .optional(),
  /** Public origin used for canonical URLs, Open Graph and the sitemap (e.g. `https://example.com`). */
  baseUrl: z.string().url().optional(),
  /** Default description and keywords when a page declares none. */
  description: z.string().optional(),
  keywords: z.array(z.string()).default([]),
  /** Default Open Graph image. */
  image: z.object({ url: z.string().min(1), alt: z.string().default("") }).optional(),
  /**
   * Tag manager settings. `containerId` is an opaque short token the server stores; the container loader renders only
   * when the platform passes `tracking` and a loader URL, and the provider's own id format is checked server-side.
   * shortcut: only the container id lives here; add fields when a second tag manager setting exists.
   */
  tagManager: z
    .object({ containerId: z.string().regex(TAG_CONTAINER_ID_PATTERN) })
    .strict()
    .optional(),
  /** Removed key, kept only to refuse a document that still sets it with an explicit message (no compatibility shim). */
  gtmId: z.never({ error: "`site.gtmId` was removed; use `site.tagManager.containerId`" }).optional(),
  /** Site-wide structured data (organisation, business) rendered on every page. */
  jsonLd: z.array(z.record(z.string(), z.unknown())).default([]),
  /** Extra paths kept out of crawlers besides `noindex` pages. */
  robotsDisallow: z.array(z.string().regex(/^\//)).default([]),
  /** Extra robots.txt lines (e.g. rules for specific crawlers), added before the sitemap line. */
  robotsExtra: z.array(z.string().regex(/^[^\r\n]*$/)).default([]),
  /** Header navigation. */
  nav: z.array(z.object({ label: z.string(), href: z.string() })).default([]),
  /** Header logo; without one the header shows the site title. */
  logo: z.object({ url: z.string().min(1), alt: z.string().default("") }).optional(),
  /** Extra links shown only in the narrow-screen menu (e.g. a booking shortcut). */
  menuLinks: z.array(z.object({ label: z.string(), href: z.string() })).default([]),
  /** Labels of the narrow-screen menu button and of its close button. */
  menuLabel: z.string().default(DEFAULT_TEXT_CATALOGUE["ui.nav.menu"]),
  closeLabel: z.string().default(DEFAULT_TEXT_CATALOGUE["ui.nav.close"]),
  /** Footer settings, passed to the SDK `SiteFooter` component; no footer when absent. */
  footer: z.record(z.string(), z.unknown()).optional(),
  /** Texts of the not-found page (defaults are English). */
  notFound: z.object({ title: z.string(), message: z.string(), homeLabel: z.string() }).optional(),
  /** Theme color overrides, keyed like the SDK color tokens (bg, text, accent, ...). */
  colors: z.record(z.string(), z.string()).default({}),
  /** Theme tokens beyond the colours: fonts, page background and section surfaces. Absent: none is emitted. */
  theme: ThemeSchema.optional(),
});

export type SiteSettings = z.infer<typeof SiteSettingsSchema>;

export const SiteDocumentSchema = z
  .object({
    site: SiteSettingsSchema,
    tenant: TenantConfigurationSchema,
    /** The texts of each listed non-default locale, by the keys of `extractText`. */
    translations: z
      .record(z.string(), TextCatalogueSchema)
      .superRefine((translations, context) => {
        const seen = new Set<string>();
        for (const key of Object.keys(translations)) {
          const code = canonicalLocale(key);
          // Two spellings of one locale would otherwise merge and drop one translation.
          if (seen.has(code))
            context.addIssue({ code: "custom", message: `Duplicate translation locale: ${code}`, path: [key] });
          seen.add(code);
        }
      })
      // Keys take the spelling of `site.locales[].code`.
      .overwrite((translations) =>
        Object.fromEntries(Object.entries(translations).map(([key, texts]) => [canonicalLocale(key), texts])),
      )
      .optional(),
  })
  .superRefine((document, context) => {
    const { locales, locale } = document.site;
    const issue = (message: string, path: (string | number)[]) => context.addIssue({ code: "custom", message, path });
    if (locales && locales[0]!.code !== locale)
      issue("The first locale must equal site.locale (the default locale)", ["site", "locales", 0, "code"]);
    const others = (locales ?? []).slice(1).map((entry) => entry.code);
    const taken = new Set(
      [...document.tenant.pages.map((page) => page.route.split("/")[1] ?? ""), ...RESERVED_FIRST_SEGMENTS].map(
        (segment) => segment.toLowerCase(),
      ),
    );
    others.forEach((code, index) => {
      if (taken.has(code.toLowerCase()))
        issue("A locale code collides with a route or reserved segment", ["site", "locales", index + 1, "code"]);
    });
    for (const code of Object.keys(document.translations ?? {}))
      if (!others.includes(code))
        issue(
          code === locale
            ? "The default locale has no translation; write its texts in the document"
            : "A translation needs its locale listed in site.locales",
          ["translations", code],
        );
  });

export type SiteDocument = z.infer<typeof SiteDocumentSchema>;
