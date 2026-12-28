/**
 * The two operations of the design patch, mirrored so this entry imports no other one. A parity test keeps the token
 * list and the operation shapes equal to the design entry.
 */
import { z } from "zod";
import { IdentifierSchema, InputRecordSchema } from "./schemas.js";

export const AGENT_TOOL_TOKEN_NAMES = Object.freeze([
  "bg",
  "surface",
  "border",
  "text",
  "textMuted",
  "accent",
  "accentHover",
  "accentContrast",
  "accent2",
  "accent2Contrast",
  "navActive",
  "heading",
  "danger",
  "fontHeading",
  "fontBody",
] as const);

export const SectionSetPropsInputSchema = z
  .object({
    op: z.literal("section.setProps"),
    pageId: IdentifierSchema,
    sectionId: IdentifierSchema,
    props: InputRecordSchema,
  })
  .strict();

export const ThemeSetTokenInputSchema = z
  .object({
    op: z.literal("theme.setToken"),
    token: z.enum(AGENT_TOOL_TOKEN_NAMES),
    value: z.string().max(4_096),
  })
  .strict();
