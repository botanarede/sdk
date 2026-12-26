import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/**
 * MarkdownPage — content component with content binding.
 * Category: content.
 * Data Bindings: content (reads data?.[0] as MarkdownData).
 * Behaviors: none observed.
 */
export const MarkdownPageContract: ComponentContract = freeze({
  category: "content",
  configSchema: z.object({
    className: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "content",
  declaredBehaviors: [],
});
