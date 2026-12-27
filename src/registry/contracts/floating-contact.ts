import { z } from "zod";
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
  }),
  slots: ["footer"],
  dataBinding: "none",
  declaredBehaviors: [],
  fields: {
    href: { kind: "contact-link", layer: "content" },
  },
});
