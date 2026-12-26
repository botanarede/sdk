import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/**
 * StructuredData — meta component for JSON-LD.
 * Category: meta.
 * Data Bindings: none (schemaData is direct prop).
 * Behaviors: none observed.
 */
export const StructuredDataContract: ComponentContract = freeze({
  category: "meta",
  configSchema: z.object({
    type: z.enum(["LocalBusiness", "Restaurant", "Event"]).optional(),
    schemaData: z.record(z.string(), z.unknown()).optional(),
  }),
  slots: ["header"],
  dataBinding: "none",
  declaredBehaviors: [],
});
