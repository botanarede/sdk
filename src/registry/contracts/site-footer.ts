import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { QuickLinkSchema } from "./shared-schemas.js";

const SocialLinkSchema = z.object({
  platform: z.string(),
  url: z.string(),
  icon: z.enum(["instagram", "whatsapp", "facebook", "youtube"]).optional(),
});

const OpeningHoursSchema = z.object({
  day: z.string(),
  value: z.string(),
});

/**
 * SiteFooter — layout component for footer slot.
 * Category: layout.
 * Data Bindings: none (all content through direct props).
 * Behaviors: none observed (links are direct anchors).
 */
export const SiteFooterContract: ComponentContract = freeze({
  category: "layout",
  configSchema: z.object({
    brandName: z.string().optional(),
    tagline: z.string().optional(),
    quickLinks: z.array(QuickLinkSchema).optional(),
    social: z.array(SocialLinkSchema).optional(),
    copyrightYear: z.number().optional(),
    logo: z.object({ url: z.string(), alt: z.string().optional() }).optional(),
    location: z
      .object({
        heading: z.string().optional(),
        address: z.string().optional(),
        mapImage: z.string().optional(),
        mapAlt: z.string().optional(),
        mapLink: z.string().optional(),
        mapLinkLabel: z.string().optional(),
        hidden: z.boolean().optional(),
      })
      .optional(),
    restrictedLink: QuickLinkSchema.optional(),
    linksHeading: z.string().optional(),
    socialHeading: z.string().optional(),
    rightsText: z.string().optional(),
    hours: z.array(OpeningHoursSchema).optional(),
    hoursHeading: z.string().optional(),
    about: z.array(z.string()).optional(),
  }),
  slots: ["footer"],
  dataBinding: "none",
  declaredBehaviors: [],
  fields: {
    brandName: { kind: "text", layer: "content" },
    tagline: { kind: "text", layer: "content" },
    "quickLinks[].label": { kind: "text", layer: "content" },
    "logo.alt": { kind: "text", layer: "content" },
    "restrictedLink.label": { kind: "text", layer: "content" },
    linksHeading: { kind: "text", layer: "content" },
    socialHeading: { kind: "text", layer: "content" },
    rightsText: { kind: "text", layer: "content" },
    "hours[].day": { kind: "text", layer: "content" },
    "hours[].value": { kind: "text", layer: "content" },
    hoursHeading: { kind: "text", layer: "content" },
    "about[]": { kind: "text", layer: "content" },
    "quickLinks[].href": { kind: "link", layer: "content" },
    "social[].url": { kind: "link", layer: "content" },
    "logo.url": { kind: "image", layer: "content" },
    "location.heading": { kind: "text", layer: "content" },
    "location.address": { kind: "text", layer: "content" },
    "location.mapImage": { kind: "image", layer: "content" },
    "location.mapAlt": { kind: "text", layer: "content" },
    "location.mapLink": { kind: "link", layer: "content" },
    "location.mapLinkLabel": { kind: "text", layer: "content" },
    "location.hidden": { kind: "boolean", layer: "behaviour" },
    "restrictedLink.href": { kind: "link", layer: "content" },
  },
});
