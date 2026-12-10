/**
 * The site document: one tenant's site settings plus its tenant configuration
 * (pages, layouts, sections, theme selection). It refers to component primitives only by registry key and to
 * behaviours only by declaration name; collections, declarations and the registry stay where they are.
 *
 * Lives in the package so the platform API validates a write with the same schema the site reads it with.
 * File shape of the operator's private file and of the stored document: `{ "site": SiteSettings, "tenant": TenantConfiguration }`.
 */
import { z } from "zod";
import { TenantConfigurationSchema } from "./tenant-config.js";

export const SiteSettingsSchema = z.object({
  /** `lang` of the document and the locale used for dates. */
  locale: z.string().default("en"),
  timeZone: z.string().default("UTC"),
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
  /** Google Tag Manager container id; the loader runs only with `SITE_TRACKING=on`. */
  gtmId: z
    .string()
    .regex(/^GTM-[A-Z0-9]+$/)
    .optional(),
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
  menuLabel: z.string().default("Menu"),
  closeLabel: z.string().default("Close"),
  /** Footer settings, passed to the SDK `SiteFooter` component; no footer when absent. */
  footer: z.record(z.string(), z.unknown()).optional(),
  /** Texts of the not-found page (defaults are English). */
  notFound: z.object({ title: z.string(), message: z.string(), homeLabel: z.string() }).optional(),
  /** Theme color overrides, keyed like the SDK color tokens (bg, text, accent, ...). */
  colors: z.record(z.string(), z.string()).default({}),
});

export type SiteSettings = z.infer<typeof SiteSettingsSchema>;

export const SiteDocumentSchema = z.object({ site: SiteSettingsSchema, tenant: TenantConfigurationSchema });

export type SiteDocument = z.infer<typeof SiteDocumentSchema>;
