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
    /** Logical media side; overrides `imagePosition` when set. `start` is left in left-to-right text. */
    mediaSide: z.enum(["start", "end"]).optional(),
    /** Column ratio of text to media; absent keeps the responsive equal-column layout. */
    columns: z.enum(["1:1", "3:2", "2:1"]).optional(),
    /** Vertical alignment of the two columns; `center` is today's look. */
    align: z.enum(["start", "center"]).optional(),
    tags: z.array(z.string()).optional(),
    links: z.array(QuickLinkSchema).optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  fields: {
    heading: { kind: "text", layer: "content" },
    "paragraphs[]": { kind: "text", layer: "content" },
    "image.alt": { kind: "text", layer: "content" },
    "tags[]": { kind: "text", layer: "content" },
    "links[].label": { kind: "text", layer: "content" },
    "image.src": { kind: "image", layer: "content" },
    "links[].href": { kind: "link", layer: "content" },
    mediaSide: { kind: "enum", layer: "appearance" },
    columns: { kind: "enum", layer: "appearance" },
    align: { kind: "enum", layer: "appearance" },
  },
});
