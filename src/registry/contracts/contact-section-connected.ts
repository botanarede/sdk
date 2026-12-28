import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { FormFieldSchema } from "./shared-schemas.js";

/**
 * ContactSectionConnected — promoted app-local connected component.
 * Derived from: component-contracts-derived.md §"Promoted App-Local Component Contracts".
 * Category: connected (multi-tenant form submission through Port).
 * Config: mirrors ContactSection (same contact details and declared form; adds the toast behaviour).
 * Data Bindings: none (contact config through direct props, submission through Port).
 * Behaviors: toast — uses use-form-binding which dispatches toast for submission feedback.
 */
export const ContactSectionConnectedContract: ComponentContract = freeze({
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
    successMessage: z.string().optional(),
    failureMessage: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: ["toast"],
  interactions: ["form"],
  fields: {
    heading: { kind: "text", layer: "content" },
    whatsappDisplay: { kind: "text", layer: "content" },
    location: { kind: "text", layer: "content" },
    submitLabel: { kind: "text", layer: "content" },
    submittingLabel: { kind: "text", layer: "content" },
    successMessage: { kind: "text", layer: "content" },
    failureMessage: { kind: "text", layer: "content" },
    email: { kind: "contact-link", layer: "content" },
    whatsapp: { kind: "contact-link", layer: "content" },
  },
});
