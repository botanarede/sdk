/**
 * Published text file.
 *
 * `GET /_cms/text/<locale>.json` is a static file on the site's own host, not an API route. It holds the texts of the
 * site in one locale as of the last page or text release. The hydration bundle applies it over the texts of the page
 * when its `textRevision` is newer. It is public content and never a control.
 */
import { z } from "zod";
import { TEXT_LOCALE_PATTERN, TextCatalogueSchema } from "../../schema/text-catalogue.js";

export { TEXT_LOCALE_PATTERN };
export const TextLocaleSchema = z.string().regex(TEXT_LOCALE_PATTERN);

/** The release path of a text file. */
export const PUBLISHED_TEXT_PATH_PATTERN = new RegExp(`^/_cms/text/${TEXT_LOCALE_PATTERN.source.slice(1, -1)}\\.json$`);

export const PublishedTextSchema = z
  .object({
    locale: TextLocaleSchema,
    /** Monotonic per tenant, stamped by the API. */
    textRevision: z.number().int().nonnegative(),
    /** Identity of the configuration snapshot the texts belong to. */
    configRevision: z.string().regex(/^[a-f0-9]{64}$/),
    text: TextCatalogueSchema,
  })
  .strict();
export type PublishedText = z.infer<typeof PublishedTextSchema>;

/** Release path of the text file of a locale. */
export function publishedTextPath(locale: string): string {
  return `/_cms/text/${locale}.json`;
}
