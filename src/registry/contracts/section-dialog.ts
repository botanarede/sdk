import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/**
 * SectionDialog — a trigger button that opens nested sections in a modal
 * panel; the URL hash `#<hash>` opens it too.
 * Category: section. Data Bindings: none. Behaviors: none.
 */
export const SectionDialogContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    triggerLabel: z.string().optional(),
    title: z.string().optional(),
    closeLabel: z.string().optional(),
    prompt: z.string().optional(),
    hash: z.string().optional(),
    sections: z.array(z.unknown()).optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["dialog"],
  fields: {
    triggerLabel: { kind: "text", layer: "content" },
    title: { kind: "text", layer: "content" },
    closeLabel: { kind: "text", layer: "content" },
    prompt: { kind: "text", layer: "content" },
    hash: { kind: "text", layer: "behaviour" },
  },
});
