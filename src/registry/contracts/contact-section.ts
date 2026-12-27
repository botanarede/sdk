import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { FormFieldSchema } from "./shared-schemas.js";

/**
 * ContactSection — connected component with form submission.
 * Category: connected (handles form submission through onSubmit callback).
 * Data Bindings: none (receives contact/form config through direct props).
 * Behaviors: none observed in shared block source.
 */
export const ContactSectionContract: ComponentContract = freeze({
  category: "connected",
  configSchema: z.object({
    heading: z.string().optional(),
    email: z.string().optional(),
    whatsapp: z.string().optional(),
    whatsappDisplay: z.string().optional(),
    location: z.string().optional(),
    fields: z.array(FormFieldSchema).optional(),
    submitLabel: z.string().optional(),
    submittingLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["form"],
  fields: {
    email: { kind: "contact-link", layer: "content" },
    whatsapp: { kind: "contact-link", layer: "content" },
  },
});
