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
    /** Space between thumbnails: `none` 0, `sm` 0.25rem, `md` 0.5rem (the default). */
    gap: z.enum(["none", "sm", "md"]).optional(),
    /** Rounded thumbnail corners; absent keeps them rounded. */
    rounded: z.boolean().optional(),
    /** Thumbnail shape; `auto` keeps the original fixed height. */
    aspect: z.enum(["auto", "square", "portrait", "landscape"]).optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["gallery", "disclosure"],
  fields: {
    "sections[].title": { kind: "text", layer: "content" },
    "sections[].images[].alt": { kind: "text", layer: "content" },
    "sections[].images[].src": { kind: "image", layer: "content" },
    "sections[].images[].thumb": { kind: "image", layer: "content" },
    initialVisibleCount: { kind: "number", layer: "behaviour" },
    gap: { kind: "enum", layer: "appearance" },
    rounded: { kind: "boolean", layer: "appearance" },
    aspect: { kind: "enum", layer: "appearance" },
  },
});
