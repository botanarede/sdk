import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/**
 * FaqAccordion — expandable questions plus FAQPage JSON-LD.
 * Category: section. Data Bindings: collection (items ?? data). Behaviors: none.
 */
export const FaqAccordionContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    items: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
    emptyMessage: z.string().optional(),
    /** `accordion` is today's divided list; `cards` puts each question in a bordered surface card. */
    variant: z.enum(["accordion", "cards"]).optional(),
    /** Which answers are open on first render: `none` (the default) or `all`. */
    defaultOpen: z.enum(["none", "all"]).optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["disclosure"],
  fields: {
    heading: { kind: "text", layer: "content" },
    "items[].question": { kind: "text", layer: "content" },
    "items[].answer": { kind: "text", layer: "content" },
    emptyMessage: { kind: "text", layer: "content" },
    variant: { kind: "enum", layer: "appearance" },
    defaultOpen: { kind: "enum", layer: "behaviour" },
  },
});
