import { z } from "zod";
import type { ConnectorConfigErrorCode } from "./errors.js";

/** `secret` is write-only; `endpoint` is an id the host supplies and resolves, never a URL. */
export const CONNECTOR_FIELD_TYPES = ["text", "integer", "select", "secret", "endpoint"] as const;

export type ConnectorFieldType = (typeof CONNECTOR_FIELD_TYPES)[number];

export const FIELD_KEY_PATTERN = /^[a-z][a-zA-Z0-9]{0,63}$/;

/** An endpoint value is a short id: no scheme, no slash, no port, no whitespace. */
export const ENDPOINT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

const TEXT_MAX_LENGTH = 1000;
const SECRET_MAX_LENGTH = 4096;

export const ConnectorFieldSchema = z
  .object({
    key: z.string().regex(FIELD_KEY_PATTERN),
    label: z.string().min(1).max(80),
    type: z.enum(CONNECTOR_FIELD_TYPES),
    required: z.boolean(),
    options: z.array(z.string().min(1).max(80)).min(1).max(50).optional(),
  })
  .strict()
  .superRefine((field, context) => {
    if (field.type === "select" && !field.options) {
      context.addIssue({ code: "custom", path: ["options"], message: "A select field needs options" });
    }
    if (field.type !== "select" && field.options) {
      context.addIssue({ code: "custom", path: ["options"], message: "Only a select field has options" });
    }
    if (field.options && new Set(field.options).size !== field.options.length) {
      context.addIssue({ code: "custom", path: ["options"], message: "Options must be unique" });
    }
  });

export type ConnectorField = z.infer<typeof ConnectorFieldSchema>;

export interface ConnectorConfigError {
  /** `settings.<key>` or `credentials.<key>`; never a value. */
  readonly field: string;
  readonly code: ConnectorConfigErrorCode;
}

type FieldOutcome =
  { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly code: ConnectorConfigErrorCode };

function parseFieldValue(field: ConnectorField, value: unknown): FieldOutcome {
  const invalid = (code: ConnectorConfigErrorCode): FieldOutcome => ({ ok: false, code });
  if (field.type === "integer") {
    if (typeof value !== "number") return invalid("invalid_type");
    return Number.isSafeInteger(value) ? { ok: true, value } : invalid("invalid_value");
  }
  if (typeof value !== "string") return invalid("invalid_type");
  if (field.type === "select") return field.options?.includes(value) ? { ok: true, value } : invalid("invalid_value");
  if (field.type === "endpoint")
    return ENDPOINT_ID_PATTERN.test(value) ? { ok: true, value } : invalid("invalid_value");
  const max = field.type === "secret" ? SECRET_MAX_LENGTH : TEXT_MAX_LENGTH;
  return value.length <= max ? { ok: true, value } : invalid("invalid_value");
}

/**
 * Validates `input` against `fields`. Only declared keys are read and returned; a missing or empty value is
 * absent. Errors name the field and a code, and never carry the value.
 */
export function parseFieldValues(
  fields: readonly ConnectorField[],
  input: unknown,
  bucket: "settings" | "credentials",
): { readonly values: Record<string, unknown>; readonly errors: ConnectorConfigError[] } {
  const source = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  const values: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  const errors: ConnectorConfigError[] = [];
  for (const field of fields) {
    const raw = Object.hasOwn(source, field.key) ? source[field.key] : undefined;
    if (raw === undefined || raw === null || raw === "") {
      if (field.required) errors.push({ field: `${bucket}.${field.key}`, code: "required" });
      continue;
    }
    const outcome = parseFieldValue(field, raw);
    if (outcome.ok) values[field.key] = outcome.value;
    else errors.push({ field: `${bucket}.${field.key}`, code: outcome.code });
  }
  return { values, errors };
}
