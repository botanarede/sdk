import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/**
 * DeclaredForm — a form drawn from the tenant's declaration and submitted
 * through the API. The host supplies the API client.
 * Category: section. Data Bindings: none (the form loads its definition).
 */
export const DeclaredFormContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    name: z.string().optional(),
    heading: z.string().optional(),
    submitLabel: z.string().optional(),
    successMessage: z.string().optional(),
    failureMessage: z.string().optional(),
    suggestions: z.record(z.string(), z.array(z.string())).optional(),
    fullLabel: z.string().optional(),
    locale: z.string().optional(),
    bookingWindowDays: z.number().int().positive().optional(),
    leaveMessage: z.string().optional(),
    selectPlaceholder: z.string().optional(),
    loadingMessage: z.string().optional(),
    submittingLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["form"],
  fields: {
    heading: { kind: "text", layer: "content" },
    submitLabel: { kind: "text", layer: "content" },
    successMessage: { kind: "text", layer: "content" },
    failureMessage: { kind: "text", layer: "content" },
    "suggestions.*[]": { kind: "text", layer: "content" },
    fullLabel: { kind: "text", layer: "content" },
    leaveMessage: { kind: "text", layer: "content" },
    selectPlaceholder: { kind: "text", layer: "content" },
    loadingMessage: { kind: "text", layer: "content" },
    submittingLabel: { kind: "text", layer: "content" },
    bookingWindowDays: { kind: "number", layer: "behaviour" },
  },
});
