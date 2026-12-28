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
    /** Date, time and place on one line (the default) or each on its own line with its icon. */
    metaLayout: z.enum(["inline", "stacked"]).optional(),
    /** Card track sizing: the default auto-fill grid, wide cards that collapse empty tracks, or one full-width card. */
    cardSize: z.enum(["auto", "wide", "full"]).optional(),
    /** Event image shape: the default fixed height, landscape 4:3, portrait 3:4, or a tall 2:3 flyer. */
    imageAspect: z.enum(["auto", "landscape", "portrait", "tall"]).optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  fields: {
    heading: { kind: "text", layer: "content" },
    emptyMessage: { kind: "text", layer: "content" },
    "items[].title": { kind: "text", layer: "content" },
    "items[].description": { kind: "text", layer: "content" },
    "items[].location": { kind: "text", layer: "content" },
    "moreLink.label": { kind: "text", layer: "content" },
    "items[].image": { kind: "image", layer: "content" },
    "items[].flyer": { kind: "image", layer: "content" },
    "items[].link": { kind: "link", layer: "content" },
    "moreLink.href": { kind: "link", layer: "content" },
    ticketLabel: { kind: "text", layer: "content" },
    ticketEvent: { kind: "text", layer: "behaviour" },
    ticketButton: { kind: "enum", layer: "appearance" },
    locale: { kind: "text", layer: "behaviour" },
    timeZone: { kind: "text", layer: "behaviour" },
    metaLayout: { kind: "enum", layer: "appearance" },
    cardSize: { kind: "enum", layer: "appearance" },
    imageAspect: { kind: "enum", layer: "appearance" },
  },
});
