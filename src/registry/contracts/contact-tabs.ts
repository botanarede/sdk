import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { TabDefinitionSchema } from "./shared-schemas.js";

/**
 * ContactTabs — section component with tab navigation.
 * Category: section.
 * Data Bindings: none (tab definitions arrive through props).
 * Behaviors: none observed (onTabChange is a callback, not a core behavior dispatch).
 */
export const ContactTabsContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    tabs: z.array(TabDefinitionSchema).optional(),
    defaultTab: z.string().optional(),
    /** Asked before leaving a tab whose form holds unsaved input. */
    leaveMessage: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["tabs"],
  fields: {
    "tabs[].label": { kind: "text", layer: "content" },
    leaveMessage: { kind: "text", layer: "content" },
    defaultTab: { kind: "text", layer: "behaviour" },
  },
});
