import { z } from "zod";
import { SURFACE_NAMES } from "../../schema/tenant-config.js";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/**
 * FloatingContact — layout component for the footer slot: one fixed bottom-right contact link.
 * Category: layout.
 * Data Bindings: none (all content through direct props).
 * Behaviors: none (a direct anchor, like the SiteFooter social links).
 */
export const FloatingContactContract: ComponentContract = freeze({
  category: "layout",
  configSchema: z.object({
    href: z.string().optional(),
    label: z.string().optional(),
    icon: z.enum(["whatsapp", "phone", "mail"]).optional(),
    /** Button diameter: `md` 3.5rem (the default), `lg` 4.5rem. */
    size: z.enum(["md", "lg"]).optional(),
    /** Theme surface token for the button; absent keeps the accent colour. */
    surface: z.enum(SURFACE_NAMES).optional(),
  }),
  slots: ["footer"],
  dataBinding: "none",
  declaredBehaviors: [],
  fields: {
    label: { kind: "text", layer: "content" },
    href: { kind: "contact-link", layer: "content" },
    icon: { kind: "enum", layer: "behaviour" },
    size: { kind: "enum", layer: "appearance" },
    surface: { kind: "enum", layer: "appearance" },
  },
});
