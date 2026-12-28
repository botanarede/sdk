import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/**
 * AlbumGrid — ordered album cards with external links and a cover preview
 * Category: section. Data Bindings: collection.
 */
export const AlbumGridContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    items: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          date: z.string().optional(),
          cover: z.string().optional(),
          link: z.string().optional(),
          order: z.number().optional(),
        }),
      )
      .optional(),
    emptyMessage: z.string().optional(),
    viewLabel: z.string().optional(),
    previewLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["gallery", "dialog"],
  fields: {
    heading: { kind: "text", layer: "content" },
    "items[].name": { kind: "text", layer: "content" },
    emptyMessage: { kind: "text", layer: "content" },
    viewLabel: { kind: "text", layer: "content" },
    previewLabel: { kind: "text", layer: "content" },
    "items[].cover": { kind: "image", layer: "content" },
    "items[].link": { kind: "link", layer: "content" },
  },
});
