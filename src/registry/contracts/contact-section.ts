import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { FormFieldSchema } from "./shared-schemas.js";

/**
 * ContactSection — connected component with form submission.
 * Category: connected (handles form submission through onSubmit callback).
 * Data Bindings: none (contact details through direct props; the form loads its declaration).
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
    /** Declared form name (default `contact`). */
    form: z.string().optional(),
    /** @deprecated Ignored by render: the fields come from the declared form. Kept so stored documents parse. */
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
