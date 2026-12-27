import { z } from "zod";
import { isPlainCssValue } from "../../core/css-value.js";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { QuickLinkSchema } from "./shared-schemas.js";

const EventItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  time: z.string().optional(),
  image: z.string().optional(),
  description: z.string().optional(),
  flyer: z.string().optional(),
  location: z.string().optional(),
  link: z.string().optional(),
});

/** A plain CSS value (colour): the theme's rule, shared in `core/css-value`. */
const PlainCssValueSchema = z.string().refine(isPlainCssValue, "Not a plain CSS value");

/**
 * EventGrid — section component with collection binding support.
 * Category: section.
 * Data Bindings: collection (uses items ?? data as EventItem[]).
 * Behaviors: none observed.
 */
export const EventGridContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    items: z.array(EventItemSchema).optional(),
    heading: z.string().optional(),
    emptyMessage: z.string().optional(),
    columns: z.string().optional(),
    theme: z.enum(["light", "dark"]).optional(),
    ticketLabel: z.string().optional(),
    ticketEvent: z.string().optional(),
    locale: z.string().optional(),
    timeZone: z.string().optional(),
    moreLink: QuickLinkSchema.optional(),
    moreLinkPosition: z.enum(["heading", "bottom"]).optional(),
    /** The "more" link as a plain `link` (the default) or drawn as a `button`. */
    moreLinkVariant: z.enum(["link", "button"]).optional(),
    /** The section title's colour; absent keeps the text colour token. */
    titleColor: PlainCssValueSchema.optional(),
    /** The card titles' colour; absent keeps the text colour token. */
    cardTitleColor: PlainCssValueSchema.optional(),
    /** Card titles in italic; absent or `false` keeps them upright. */
    cardTitleItalic: z.boolean().optional(),
    /** The ticket button: `inline` (the default) or `block`, full width with uppercase text. */
    ticketButton: z.enum(["inline", "block"]).optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  fields: {
    "items[].image": { kind: "image", layer: "content" },
    "items[].flyer": { kind: "image", layer: "content" },
    "items[].link": { kind: "link", layer: "content" },
    "moreLink.href": { kind: "link", layer: "content" },
    ticketEvent: { kind: "text", layer: "behaviour" },
  },
});
