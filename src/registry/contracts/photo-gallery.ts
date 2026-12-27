import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

const GalleryImageItemSchema = z.object({
  src: z.string(),
  alt: z.string(),
  thumb: z.string().optional(),
});

const GallerySectionSchema = z.object({
  title: z.string().optional(),
  images: z.array(GalleryImageItemSchema),
});

/**
 * PhotoGallery — section component with collection binding.
 * Category: section.
 * Data Bindings: collection (uses sections ?? data as GallerySection[]).
 * Behaviors: none observed.
 */
export const PhotoGalleryContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    sections: z.array(GallerySectionSchema).optional(),
    initialVisibleCount: z.number().optional(),
    columns: z.number().int().min(1).max(6).optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["gallery", "disclosure"],
  fields: {
    "sections[].images[].src": { kind: "image", layer: "content" },
    "sections[].images[].thumb": { kind: "image", layer: "content" },
    initialVisibleCount: { kind: "number", layer: "behaviour" },
  },
});
