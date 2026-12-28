import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

const MenuTabSchema = z.object({
  label: z.string(),
  value: z.string(),
});

const MenuRowSchema = z
  .object({
    group: z.string(),
    name: z.string(),
    origin: z.string().optional(),
    description: z.string().optional(),
    price: z.number(),
    image: z.string().optional(),
    order: z.number().optional(),
  })
  // Rows may carry other fields: `tabField` can name any of them.
  .passthrough();

/**
 * MenuList — section component with collection binding: priced rows in tabs.
 * Category: section.
 * Data Bindings: collection (uses items ?? data as rows; the binding query chooses the menu).
 * Behaviors: none (tab state is local).
 */
export const MenuListContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    items: z.array(MenuRowSchema).optional(),
    heading: z.string().optional(),
    tabs: z.array(MenuTabSchema).optional(),
    tabField: z.string().optional(),
    locale: z.string().optional(),
    currency: z.string().optional(),
    showImages: z.boolean().optional(),
    showDescription: z.boolean().optional(),
    emptyMessage: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["tabs"],
  fields: {
    heading: { kind: "text", layer: "content" },
    "tabs[].label": { kind: "text", layer: "content" },
    "items[].name": { kind: "text", layer: "content" },
    "items[].origin": { kind: "text", layer: "content" },
    "items[].description": { kind: "text", layer: "content" },
    emptyMessage: { kind: "text", layer: "content" },
    "items[].image": { kind: "image", layer: "content" },
    tabField: { kind: "text", layer: "behaviour" },
  },
});
