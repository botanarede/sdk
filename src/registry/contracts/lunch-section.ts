import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

const GalleryImageSchema = z.object({
  src: z.string(),
  alt: z.string(),
});

/**
 * LunchSection — section component with media.
 * Category: section.
 * Data Bindings: none (media arrives through direct props).
 * Behaviors: none observed.
 */
export const LunchSectionContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    previewImage: z.string().optional(),
    videoUrl: z.string().optional(),
    galleryImages: z.array(GalleryImageSchema).optional(),
    videoKind: z.enum(["file", "embed"]).optional(),
    info: z.string().optional(),
    links: z.array(z.object({ label: z.string(), href: z.string() })).optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  fields: {
    heading: { kind: "text", layer: "content" },
    info: { kind: "text", layer: "content" },
    "galleryImages[].alt": { kind: "text", layer: "content" },
    "links[].label": { kind: "text", layer: "content" },
    previewImage: { kind: "image", layer: "content" },
    videoUrl: { kind: "link", layer: "content" },
    "galleryImages[].src": { kind: "image", layer: "content" },
    "links[].href": { kind: "link", layer: "content" },
    videoKind: { kind: "enum", layer: "behaviour" },
  },
});
