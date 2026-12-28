import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { ImageWithAltSchema } from "./shared-schemas.js";

/**
 * CtaBanner — section component: title, lines, an optional image and one call-to-action link.
 * Category: section.
 * Data Bindings: none (all content through direct props).
 * Behaviors: none (the call to action is a direct anchor).
 */
export const CtaBannerContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    title: z.string().optional(),
    lines: z.array(z.string()).optional(),
    image: ImageWithAltSchema.optional(),
    ctaLabel: z.string().optional(),
    ctaHref: z.string().optional(),
    /** `split` (today's side-by-side layout) or `strip` (text surface, image band and button in one row). */
    layout: z.enum(["split", "strip"]).optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  fields: {
    title: { kind: "text", layer: "content" },
    "lines[]": { kind: "text", layer: "content" },
    "image.alt": { kind: "text", layer: "content" },
    ctaLabel: { kind: "text", layer: "content" },
    "image.src": { kind: "image", layer: "content" },
    ctaHref: { kind: "link", layer: "content" },
    layout: { kind: "enum", layer: "appearance" },
  },
});
