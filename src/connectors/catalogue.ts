import { z } from "zod";

/** `<domain>.<collection>.<method>`, camelCase segments. Ids are append-only; a breaking change is a new id. */
export const CAPABILITY_ID_PATTERN = /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*){2}$/;

export const CAPABILITY_EFFECTS = ["read", "write"] as const;

export type CapabilityEffect = (typeof CAPABILITY_EFFECTS)[number];

export type CapabilityId = string;

export const CapabilityIdSchema = z.string().max(96).regex(CAPABILITY_ID_PATTERN);

export const CapabilityEntrySchema = z.object({ id: CapabilityIdSchema, effect: z.enum(CAPABILITY_EFFECTS) }).strict();

export type CapabilityEntry = z.infer<typeof CapabilityEntrySchema>;

/** A catalogue: valid entries with no duplicate id. */
export const CapabilityCatalogueSchema = z.array(CapabilityEntrySchema).superRefine((entries, context) => {
  const seen = new Set<string>();
  entries.forEach((entry, index) => {
    if (seen.has(entry.id)) {
      context.addIssue({ code: "custom", path: [index, "id"], message: "Duplicate capability id" });
    }
    seen.add(entry.id);
  });
});
