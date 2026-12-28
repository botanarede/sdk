import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

const MediaItemSchema = z.object({
  title: z.string(),
  poster: z.string(),
  videoUrl: z.string().optional(),
});

/**
 * MediaGallery — section component with media items.
 * Category: section.
 * Data Bindings: none (reads only direct items prop).
 * Behaviors: none observed (dialog is local state).
 */
export const MediaGalleryContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    items: z.array(MediaItemSchema).optional(),
    heading: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["gallery"],
  fields: {
    heading: { kind: "text", layer: "content" },
    "items[].title": { kind: "text", layer: "content" },
    "items[].poster": { kind: "image", layer: "content" },
    "items[].videoUrl": { kind: "link", layer: "content" },
  },
});
