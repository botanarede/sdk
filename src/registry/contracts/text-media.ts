import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { QuickLinkSchema, ImageWithAltSchema } from "./shared-schemas.js";

/**
 * TextMedia — section component: heading, paragraphs and an optional image beside them.
 * Category: section.
 * Data Bindings: none (all content through direct props).
 * Behaviors: none (links are direct anchors; tags are plain labels).
 */
export const TextMediaContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    paragraphs: z.array(z.string()).optional(),
    image: ImageWithAltSchema.optional(),
    imagePosition: z.enum(["left", "right"]).optional(),
    tags: z.array(z.string()).optional(),
    links: z.array(QuickLinkSchema).optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  fields: {
    "image.src": { kind: "image", layer: "content" },
    "links[].href": { kind: "link", layer: "content" },
  },
});
