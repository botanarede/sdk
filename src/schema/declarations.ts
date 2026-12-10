/**
 * Form/action declarations — the single source for a tenant's declarative
 * forms and actions.
 *
 * A declaration names a field's rendering type, its JSON-Schema-lite input
 * shape, the SDK operation it invokes, and whether that operation requires
 * a confirmation token. The API executor validates submissions against the
 * same declaration the React form renderer reads to build its fields, and
 * later (WebMCP, MCP) the same declaration projects to tool
 * definitions — never a second, parallel definition.
 *
 * The JSON Schema subset supported here is intentionally small: it covers
 * exactly the supported field types (text, textarea, number, date, time,
 * select, switch) plus the cross-field structure a submission needs
 * (object/required). This is plain code, not a dependency — no
 * general-purpose JSON Schema validator is pulled in for a fixed, small
 * subset.
 *
 * Architecture: declarative forms/actions; a single declaration source
 * projected to UI/WebMCP/MCP.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Field-level JSON Schema (input) — the supported subset
// ---------------------------------------------------------------------------

/** Field rendering types the React form renderer and executor both understand. */
export const FIELD_TYPES = [
  "text",
  "textarea",
  "number",
  "date",
  "time",
  "select",
  "switch",
  "image",
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

/**
 * One field's JSON-Schema-lite shape plus the rendering metadata the form
 * renderer needs (label, field type, options for `select`). Field order in
 * the declaration's `properties` (a plain object, so insertion order is
 * preserved) is the order the renderer and the executor both honor.
 */
export const FieldSchemaSchema = z.object({
  /** Rendering type — drives both the renderer's widget and the executor's coercion. */
  fieldType: z.enum(FIELD_TYPES),
  /** Human-readable label shown by the renderer. */
  label: z.string().min(1, "Field label must not be empty"),
  /**
   * Optional human/agent-readable description of the field's purpose,
   * beyond the short `label` — the extra context a WebMCP/MCP tool
   * projection needs to explain the field without a
   * second, parallel definition. Not rendered as a UI label.
   */
  description: z.string().min(1, "Field description must not be empty when present").optional(),
  /** Optional validation-failure message shown by the renderer; a stable default is used otherwise. */
  validationMessage: z.string().optional(),
  /** `select` fields: the allowed option values (also enforced server-side as an enum). */
  options: z.array(z.string().min(1)).optional(),
  /** JSON Schema `minLength`/`min`/`max` — kept generic so both string and number fields share one shape. */
  minLength: z.number().int().nonnegative().optional(),
  maxLength: z.number().int().nonnegative().optional(),
  /** Value shape for text fields; `email` and `phone` are checked on the server. */
  format: z.enum(["email", "phone"]).optional(),
  minimum: z.number().optional(),
  maximum: z.number().optional(),
  /**
   * The value must be the id of an existing item in `table` (e.g. an
   * event select fed by the agenda). With `upcomingField`, the
   * referenced item's date in that field must also be today or later, so
   * a past event can never be chosen even by a crafted request.
   */
  reference: z
    .object({
      table: z.string().min(1),
      upcomingField: z.string().min(1).optional(),
      /** Item field shown as the option label (default `title`). */
      labelField: z.string().min(1).optional(),
    })
    .optional(),
});

export type FieldSchema = z.infer<typeof FieldSchemaSchema>;

/**
 * The declaration's `input`: an object schema whose `properties` values are
 * {@link FieldSchema}. This is the declaration's JSON Schema — deliberately
 * a narrow subset (object + properties + required), sufficient to validate
 * every supported field type without a general JSON Schema engine.
 */
export const InputSchemaSchema = z.object({
  type: z.literal("object"),
  /** Field order here is preserved and is the order the renderer uses. */
  properties: z.record(z.string().min(1), FieldSchemaSchema),
  required: z.array(z.string().min(1)).default([]),
});

export type InputSchema = z.infer<typeof InputSchemaSchema>;

// ---------------------------------------------------------------------------
// Form/Action Declaration
// ---------------------------------------------------------------------------

/**
 * The SDK operation a declaration invokes. `submit-form` stores the
 * submission (DynamicTable) and routes mail by `mailType`; other
 * operation kinds are declarative tenant endpoints composed
 * from SDK operations with an outbound-host allowlist.
 */
export const OperationKindSchema = z.enum(["submit-form", "endpoint"]);
export type OperationKind = z.infer<typeof OperationKindSchema>;

/** Declarative endpoint operation detail — present when `kind === "endpoint"`. */
export const EndpointOperationSchema = z.object({
  kind: z.literal("endpoint"),
  /** Outbound hosts this endpoint may call — enforced before any fetch. */
  allowedHosts: z.array(z.string().min(1)).default([]),
  /**
   * The fixed destination. The caller never supplies a URL;
   * a stored declaration without one answers 501 `ENDPOINT_NOT_CONFIGURED`.
   */
  url: z.string().min(1).optional(),
  /** HTTP method of the call (default `POST`); `GET` sends no body. */
  method: z.enum(["GET", "POST"]).optional(),
});

/**
 * Slot-booking rule for a `submit-form` operation (e.g. a
 * reservation). The server refuses a date in the past, on a weekday not in
 * `weekdays`, listed in `blockedDates`, a slot not in `slots`, and a slot
 * already holding `capacity` stored submissions for that date. Capacity
 * can be read from a tenant data item (`capacityFrom`), so an editor
 * changes it without touching the declaration; `capacity` is the fallback.
 */
export const BookingRuleSchema = z.object({
  /** Input field holding the booked day (`YYYY-MM-DD`). */
  dateField: z.string().min(1),
  /** Input field holding the booked slot (one of `slots`). */
  slotField: z.string().min(1),
  /** Allowed weekdays, 0 = Sunday … 6 = Saturday. */
  weekdays: z.array(z.number().int().min(0).max(6)).min(1),
  /** Allowed slot values, e.g. `["12:00", "13:00"]`. */
  slots: z.array(z.string().min(1)).min(1),
  /** Days (`YYYY-MM-DD`) on which nothing can be booked. */
  blockedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  /** IANA time zone that defines "today" for the past-date check (default UTC). */
  timeZone: z.string().min(1).optional(),
  /** Maximum stored submissions per date + slot. */
  capacity: z.number().int().positive(),
  /** Optional tenant data item overriding `capacity` (a positive number in `field`). */
  capacityFrom: z
    .object({ table: z.string().min(1), id: z.string().min(1), field: z.string().min(1) })
    .optional(),
});
export type BookingRule = z.infer<typeof BookingRuleSchema>;

/** Form submission operation detail — present when `kind === "submit-form"`. */
export const SubmitFormOperationSchema = z.object({
  kind: z.literal("submit-form"),
  /** Physical table (via DynamicTable) the submission is stored in. */
  table: z.string().min(1),
  /** Submission `type` used for tenant mail routing — defaults to the declaration name. */
  mailType: z.string().min(1).optional(),
  /** Optional slot-booking rule. */
  booking: BookingRuleSchema.optional(),
});

export const OperationSchema = z.discriminatedUnion("kind", [
  SubmitFormOperationSchema,
  EndpointOperationSchema,
]);
export type Operation = z.infer<typeof OperationSchema>;

/**
 * One form or action declared ONCE in the tenant schema. `name` is
 * the stable identifier used by the API route, the renderer, and (later)
 * WebMCP/MCP tool projection — never re-declared.
 */
export const DeclarationSchema = z.object({
  name: z.string().min(1, "Declaration name must not be empty"),
  description: z.string().min(1, "Declaration description must not be empty"),
  input: InputSchemaSchema,
  operation: OperationSchema,
  requiresConfirmation: z.boolean().default(false),
  /**
   * Who may submit. `member` (default) needs a signed-in principal allowed
   * by `can()`. `public` is a visitor form: no principal, but a valid
   * client attestation is required and the stored record keeps only the
   * declared fields.
   */
  access: z.enum(["member", "public"]).optional(),
});

export type Declaration = z.infer<typeof DeclarationSchema>;

/** A tenant's full set of declarations, keyed by `name` for O(1) lookup by the executor. */
export const DeclarationSetSchema = z.record(z.string().min(1), DeclarationSchema);
export type DeclarationSet = z.infer<typeof DeclarationSetSchema>;
