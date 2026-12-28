import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

/**
 * RadarSection — promoted app-local section component.
 * Derived from: component-contracts-derived.md §"Promoted App-Local Component Contracts".
 * Category: section.
 * Config: heading, limit, columns, emptyMessage (article listing pattern like EventGrid).
 * Data Bindings: collection (radar articles from collection port).
 * Behaviors: route-navigate — PRD-declared intent; first consumer of BehaviorDispatcher route-navigate type.
 */
export const RadarSectionContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    limit: z.number().optional(),
    columns: z.string().optional(),
    emptyMessage: z.string().optional(),
    /** Path prefix the site is served under; card links are prefixed with it exactly once. */
    basePath: z.string().optional(),
    /** Articles as a direct prop, when no collection binding feeds the section. */
    items: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          excerpt: z.string().optional(),
          image: z.string().optional(),
          slug: z.string().optional(),
          date: z.string().optional(),
        }),
      )
      .optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: ["route-navigate"],
  fields: {
    heading: { kind: "text", layer: "content" },
    emptyMessage: { kind: "text", layer: "content" },
    "items[].title": { kind: "text", layer: "content" },
    "items[].excerpt": { kind: "text", layer: "content" },
    "items[].image": { kind: "image", layer: "content" },
    basePath: { kind: "text", layer: "behaviour" },
    limit: { kind: "number", layer: "behaviour" },
  },
});
