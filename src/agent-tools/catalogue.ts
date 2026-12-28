/**
 * The tenant and visitor tools. No input names a tenant, a host or a URL: the server takes the tenant from the
 * connection, never from an argument.
 */
import { z } from "zod";
import type { AgentToolDefinition } from "./definition.js";
import { SectionSetPropsInputSchema, ThemeSetTokenInputSchema } from "./design-mirror.js";
import {
  ApprovalRequestSchema,
  DraftInputShape,
  DraftResultSchema,
  IdentifierSchema,
  INPUT_KEY_LENGTH,
  InputRecordSchema,
  LocaleSchema,
  OutputRecordSchema,
  PageInputShape,
  SiteIdSchema,
  VersionSchema,
  pageOutput,
  tenantData,
  textRecord,
} from "./schemas.js";

/** Bumped when a tool is added, removed or changes its input or output. */
export const AGENT_TOOL_CONTRACT_VERSION = 1;

function tool<const Name extends string, Input extends z.ZodType, Output extends z.ZodType>(
  definition: AgentToolDefinition<Input, Output, Name>,
): AgentToolDefinition<Input, Output, Name> {
  return Object.freeze(definition);
}

const none = z.object({}).strict();
const page = z.object(PageInputShape).strict();

const rowsOutput = pageOutput(z.object({ id: IdentifierSchema, fields: tenantData(OutputRecordSchema) }).strict());

const viewerRead = { audience: "tenant", minRole: "viewer", effect: "read", idempotent: true } as const;
const editorDraft = { audience: "tenant", minRole: "editor", effect: "draft", idempotent: false } as const;
const editorRequest = { audience: "tenant", minRole: "editor", effect: "request", idempotent: false } as const;
const visitorRead = {
  audience: "visitor",
  minRole: "none",
  scope: "public:read",
  effect: "read",
  idempotent: true,
} as const;

export const AGENT_TOOL_CATALOGUE = Object.freeze([
  tool({
    ...viewerRead,
    name: "site.get",
    title: "Get the site document",
    description: "Read the current site document and its version.",
    scope: "site:read",
    input: none,
    output: z.object({ version: VersionSchema, document: tenantData(OutputRecordSchema) }).strict(),
  }),
  tool({
    ...viewerRead,
    name: "pages.list",
    title: "List pages",
    description: "List the pages of the site with their ids, paths and titles.",
    scope: "site:read",
    input: page,
    output: pageOutput(
      z
        .object({ pageId: SiteIdSchema, path: z.string().max(2_048), title: tenantData(z.string().max(1_024)) })
        .strict(),
    ),
  }),
  tool({
    ...viewerRead,
    name: "schema.get",
    title: "Get component schemas",
    description: "Read the design manifest: the components, their editable fields and props schemas.",
    scope: "site:read",
    input: z.object({ componentKeys: z.array(z.string().min(1).max(128)).max(50).optional() }).strict(),
    output: z.object({ engineVersion: z.string().max(64), manifest: OutputRecordSchema }).strict(),
  }),
  tool({
    ...viewerRead,
    name: "collection.items.list",
    title: "List collection items",
    description: "List the items of one content collection.",
    scope: "collection:read",
    input: z.object({ collection: IdentifierSchema, ...PageInputShape }).strict(),
    output: rowsOutput,
  }),
  tool({
    ...editorDraft,
    name: "page.draft.patch",
    title: "Change section content in the draft",
    description: "Set props of page sections in the draft. Nothing is published.",
    scope: "site:draft",
    input: z.object({ ...DraftInputShape, operations: z.array(SectionSetPropsInputSchema).min(1).max(100) }).strict(),
    output: DraftResultSchema,
  }),
  tool({
    ...viewerRead,
    name: "page.preview",
    title: "Preview a draft page",
    description: "Render one page of the draft as HTML.",
    scope: "site:read",
    input: z.object({ pageId: SiteIdSchema, viewport: z.enum(["desktop", "mobile"]).optional() }).strict(),
    output: z.object({ engineVersion: z.string().max(64), html: tenantData(z.string().max(2_000_000)) }).strict(),
  }),
  tool({
    ...editorDraft,
    name: "theme.draft.set",
    title: "Change theme tokens in the draft",
    description: "Set colour and font tokens of the theme in the draft. Nothing is published.",
    scope: "theme:draft",
    input: z.object({ ...DraftInputShape, operations: z.array(ThemeSetTokenInputSchema).min(1).max(100) }).strict(),
    output: DraftResultSchema,
  }),
  tool({
    ...editorDraft,
    name: "collection.items.set",
    title: "Change collection items in the draft",
    description: "Set items of one content collection in the draft. Nothing is published.",
    scope: "collection:draft",
    input: z
      .object({
        ...DraftInputShape,
        collection: IdentifierSchema,
        items: z
          .array(z.object({ id: IdentifierSchema, fields: InputRecordSchema }).strict())
          .min(1)
          .max(100),
      })
      .strict(),
    output: DraftResultSchema,
  }),
  tool({
    ...editorRequest,
    name: "release.request-publish",
    title: "Ask to publish the draft",
    description: "Ask for the draft to be published. A person approves or rejects the request.",
    scope: "release:request",
    input: z.object({ expectedVersion: VersionSchema, note: z.string().max(500).optional() }).strict(),
    output: ApprovalRequestSchema,
  }),
  tool({
    ...viewerRead,
    name: "locale.list",
    title: "List site locales",
    description: "List the default locale and all locales of the site.",
    scope: "text:read",
    input: none,
    output: z.object({ defaultLocale: LocaleSchema, locales: z.array(LocaleSchema).max(100) }).strict(),
  }),
  tool({
    ...viewerRead,
    name: "text.get",
    title: "Get site texts",
    description: "Read the texts of the site in one locale, by text key.",
    scope: "text:read",
    input: z.object({ locale: LocaleSchema }).strict(),
    output: z
      .object({ locale: LocaleSchema, version: VersionSchema, texts: tenantData(textRecord(5_000, 100_000)) })
      .strict(),
  }),
  tool({
    ...editorDraft,
    name: "text.set",
    title: "Change site texts in the draft",
    description: "Set texts of one locale in the draft, by text key. Nothing is published.",
    scope: "text:draft",
    input: z
      .object({
        ...DraftInputShape,
        locale: LocaleSchema,
        texts: textRecord(500, 4_096, INPUT_KEY_LENGTH),
      })
      .strict(),
    output: DraftResultSchema,
  }),
  tool({
    ...editorRequest,
    name: "text.apply",
    title: "Ask to publish text changes",
    description: "Ask for a text-only change of one locale to be published. A person approves or rejects the request.",
    scope: "text:request",
    input: z.object({ locale: LocaleSchema, expectedVersion: VersionSchema }).strict(),
    output: ApprovalRequestSchema,
  }),
  tool({
    ...visitorRead,
    name: "agenda.list",
    title: "List the public agenda",
    description: "List the public events of the site.",
    input: page,
    output: rowsOutput,
  }),
  tool({
    ...visitorRead,
    name: "menu.list",
    title: "List the public menu",
    description: "List the public menu entries of the site.",
    input: page,
    output: rowsOutput,
  }),
  tool({
    ...visitorRead,
    name: "form.availability",
    title: "Check a form",
    description: "Say whether a public form is open and which choices it offers. It submits nothing.",
    input: z.object({ formId: IdentifierSchema }).strict(),
    output: z
      .object({
        open: z.boolean(),
        options: tenantData(
          z
            .record(
              z.string().max(128),
              z.array(z.object({ value: z.string().max(256), label: z.string().max(1_024) }).strict()).max(500),
            )
            .refine((fields) => Object.keys(fields).length <= 100, "Too many fields")
            .meta({ maxProperties: 100 }),
        ),
      })
      .strict(),
  }),
] as const);

export type AgentToolName = (typeof AGENT_TOOL_CATALOGUE)[number]["name"];
