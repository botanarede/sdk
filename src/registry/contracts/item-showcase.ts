import { z } from "zod";
import { SURFACE_NAMES } from "../../schema/tenant-config.js";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/** Which column of a bound row feeds each part of the showcase. Unmapped columns are ignored. */
const FieldMapSchema = z
  .object({
    title: z.string(),
    description: z.string().optional(),
    value: z.string().optional(),
    group: z.string().optional(),
    image: z.string().optional(),
    subtitle: z.string().optional(),
  })
  .strict();

const ValueFormatSchema = z
  .object({
    kind: z.enum(["currency", "number", "text"]),
    locale: z.string().optional(),
    currency: z.string().length(3).optional(),
  })
  .strict();

/**
 * ItemShowcase — section component with collection binding: a tabbed item list and an image carousel.
 * Category: section.
 * Data Bindings: collection (uses items ?? data as rows; the binding query chooses the collection).
 * Behaviors: none (tabs, disclosures and carousel state are local).
 */
export const ItemShowcaseContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    items: z.array(z.record(z.string(), z.unknown())).optional(),
    fieldMap: FieldMapSchema.optional(),
    heading: z.string().optional(),
    emptyMessage: z.string().optional(),
    detailsLabel: z.string().optional(),
    groupOrder: z.array(z.string()).optional(),
    valueFormat: ValueFormatSchema.optional(),
    carousel: z.enum(["items", "none"]).optional(),
    carouselSide: z.enum(["start", "end"]).optional(),
    /** Surface token for the list card, e.g. a light card on a dark band. */
    cardSurface: z.enum(SURFACE_NAMES).optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["tabs", "disclosure", "carousel"],
  motion: ["transition"],
  fields: {
    "items[].title": { kind: "text", layer: "content" },
    "items[].subtitle": { kind: "text", layer: "content" },
    "items[].description": { kind: "text", layer: "content" },
    "items[].value": { kind: "text", layer: "content" },
    "items[].group": { kind: "text", layer: "content" },
    heading: { kind: "text", layer: "content" },
    emptyMessage: { kind: "text", layer: "content" },
    detailsLabel: { kind: "text", layer: "content" },
    groupOrder: { kind: "text", layer: "behaviour" },
    "fieldMap.title": { kind: "text", layer: "behaviour" },
    "fieldMap.description": { kind: "text", layer: "behaviour" },
    "fieldMap.value": { kind: "text", layer: "behaviour" },
    "fieldMap.group": { kind: "text", layer: "behaviour" },
    "fieldMap.image": { kind: "text", layer: "behaviour" },
    "fieldMap.subtitle": { kind: "text", layer: "behaviour" },
    "valueFormat.kind": { kind: "enum", layer: "behaviour" },
    "valueFormat.locale": { kind: "text", layer: "behaviour" },
    "valueFormat.currency": { kind: "text", layer: "behaviour" },
    carousel: { kind: "enum", layer: "behaviour" },
    carouselSide: { kind: "enum", layer: "behaviour" },
    cardSurface: { kind: "enum", layer: "appearance" },
  },
});
