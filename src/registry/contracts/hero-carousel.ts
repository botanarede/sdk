import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { QuickLinkSchema } from "./shared-schemas.js";

const CarouselSlideSchema = z.object({
  desktopImage: z.string(),
  mobileImage: z.string().optional(),
  alt: z.string(),
  caption: z.string().optional(),
});

const HeroCarouselOverlaySchema = z.object({
  logo: z.string().optional(),
  logoAlt: z.string().optional(),
  title: z.string().optional(),
  tagline: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaHref: z.string().optional(),
  /** Several call-to-action links. */
  actions: z.array(QuickLinkSchema).optional(),
  align: z.enum(["center", "bottom-left"]).optional(),
});

/**
 * HeroCarousel — section component with slides.
 * Category: section.
 * Data Bindings: none (slides and overlay are direct props).
 * Behaviors: none observed (CTA is a direct anchor).
 */
export const HeroCarouselContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    slides: z.array(CarouselSlideSchema).optional(),
    autoplay: z.boolean().optional(),
    interval: z.number().optional(),
    overlay: HeroCarouselOverlaySchema.optional(),
    height: z.string().optional(),
    arrows: z.boolean().optional(),
    /** Slide dots; shown (the default) with two or more slides, `false` hides them. */
    dots: z.boolean().optional(),
    prevLabel: z.string().optional(),
    nextLabel: z.string().optional(),
    /** How a slide change looks; absent keeps the original markup and behaviour. */
    transition: z.enum(["fade", "slide", "none"]).optional(),
    /** Accessible names of the pause and play button shown while autoplay is on. */
    pauseLabel: z.string().optional(),
    playLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["carousel"],
  motion: ["transition"],
  fields: {
    "slides[].alt": { kind: "text", layer: "content" },
    "slides[].caption": { kind: "text", layer: "content" },
    "overlay.logoAlt": { kind: "text", layer: "content" },
    "overlay.title": { kind: "text", layer: "content" },
    "overlay.tagline": { kind: "text", layer: "content" },
    "overlay.ctaLabel": { kind: "text", layer: "content" },
    "overlay.actions[].label": { kind: "text", layer: "content" },
    prevLabel: { kind: "text", layer: "content" },
    nextLabel: { kind: "text", layer: "content" },
    pauseLabel: { kind: "text", layer: "content" },
    playLabel: { kind: "text", layer: "content" },
    "slides[].desktopImage": { kind: "image", layer: "content" },
    "slides[].mobileImage": { kind: "image", layer: "content" },
    "overlay.logo": { kind: "image", layer: "content" },
    "overlay.ctaHref": { kind: "link", layer: "content" },
    "overlay.actions[].href": { kind: "link", layer: "content" },
    autoplay: { kind: "boolean", layer: "behaviour" },
    interval: { kind: "number", layer: "behaviour" },
    dots: { kind: "boolean", layer: "behaviour" },
    transition: { kind: "enum", layer: "behaviour" },
  },
});
