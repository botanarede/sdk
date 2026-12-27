import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

const MenuPageSchema = z.object({
  front: z.string(),
  back: z.string().optional(),
  label: z.string().optional(),
});

/**
 * MenuDisplay — content component with page navigation.
 * Category: content.
 * Data Bindings: none (pages arrive through direct prop).
 * Behaviors: none observed (fullscreen callback not dispatched).
 */
export const MenuDisplayContract: ComponentContract = freeze({
  category: "content",
  configSchema: z.object({
    pages: z.array(MenuPageSchema).optional(),
    frontLabel: z.string().optional(),
    backLabel: z.string().optional(),
    fullscreenLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["gallery", "dialog"],
  fields: {
    "pages[].front": { kind: "image", layer: "content" },
    "pages[].back": { kind: "image", layer: "content" },
  },
});
