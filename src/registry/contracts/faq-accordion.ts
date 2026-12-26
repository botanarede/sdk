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
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["disclosure"],
});
