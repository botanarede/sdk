import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";
import { TabDefinitionSchema } from "./shared-schemas.js";

/**
 * ContactTabsAdvanced — promoted app-local component with advanced tab interactions.
 * Derived from: component-contracts-derived.md §"Promoted App-Local Component Contracts".
 * Category: section.
 * Config: mirrors ContactTabs plus tabGroupId for cross-component synchronization.
 * Data Bindings: none (tab definitions through props).
 * Behaviors: tab-sync — PRD-declared intent; first consumer of BehaviorDispatcher tab-sync type.
 */
export const ContactTabsAdvancedContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    tabs: z.array(TabDefinitionSchema).optional(),
    defaultTab: z.string().optional(),
    tabGroupId: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: ["tab-sync"],
  interactions: ["tabs"],
  fields: {
    "tabs[].label": { kind: "text", layer: "content" },
    defaultTab: { kind: "text", layer: "behaviour" },
    tabGroupId: { kind: "text", layer: "behaviour" },
  },
});
