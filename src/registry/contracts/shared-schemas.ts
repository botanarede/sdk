import { z } from "zod";

export const FormFieldSchema = z.object({
  name: z.string(),
  label: z.string(),
  type: z.enum(["text", "email", "tel", "textarea"]),
  required: z.boolean().optional(),
  placeholder: z.string().optional(),
});

export const TabDefinitionSchema = z.strictObject({
  id: z.string(),
  label: z.string(),
  /** Nested section configs rendered by the host renderer. */
  sections: z
    .array(z.object({ id: z.string(), type: z.string(), props: z.record(z.string(), z.unknown()).optional() }))
    .optional(),
});

export const QuickLinkSchema = z.object({
  label: z.string(),
  href: z.string(),
});

export const ImageWithAltSchema = z.object({
  src: z.string(),
  alt: z.string(),
});
