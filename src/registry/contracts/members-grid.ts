import { z } from "zod";
import type { ComponentContract } from "../component-contract.js";
import { freeze } from "./freeze.js";

const MemberItemSchema = z.object({
  name: z.string(),
  instrument: z.string(),
  photo: z.string(),
  instagram: z.string().optional(),
});

/**
 * MembersGrid — section component with member cards.
 * Category: section.
 * Data Bindings: none (members arrive through direct prop).
 * Behaviors: none observed (Instagram is a direct anchor).
 */
export const MembersGridContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    members: z.array(MemberItemSchema).optional(),
    heading: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  fields: {
    heading: { kind: "text", layer: "content" },
    "members[].name": { kind: "text", layer: "content" },
    "members[].instrument": { kind: "text", layer: "content" },
    "members[].photo": { kind: "image", layer: "content" },
    "members[].instagram": { kind: "link", layer: "content" },
  },
});
