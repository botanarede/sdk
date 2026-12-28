/**
 * Building blocks of the tool inputs and outputs. Every limit is a contract ceiling: a server keeps its own, stricter
 * limits and validates every input again with the full SDK schemas.
 */
import { z } from "zod";

interface JsonLimits {
  readonly depth: number;
  readonly nodes: number;
  readonly stringLength: number;
  readonly totalStringLength: number;
  readonly keys: number;
  readonly keyLength: number;
  readonly items: number;
}

/** Ceilings of a free-form value an agent sends. */
const INPUT_LIMITS: JsonLimits = {
  depth: 8,
  nodes: 2_000,
  stringLength: 4_096,
  totalStringLength: 65_536,
  keys: 200,
  keyLength: 128,
  items: 500,
};

/** Ceilings of a free-form value a server returns, wide enough for a whole site document. */
const OUTPUT_LIMITS: JsonLimits = {
  depth: 32,
  nodes: 200_000,
  stringLength: 100_000,
  totalStringLength: 5_000_000,
  keys: 5_000,
  keyLength: 1_024,
  items: 10_000,
};

/** The first reason a value is not bounded JSON, or `undefined`. Iterative, so a cyclic value ends at a limit. */
function jsonProblem(root: unknown, limits: JsonLimits): string | undefined {
  const stack: { value: unknown; depth: number }[] = [{ value: root, depth: 0 }];
  let nodes = 0;
  let totalStringLength = 0;

  while (stack.length > 0) {
    const { value, depth } = stack.pop()!;
    nodes += 1;
    if (nodes > limits.nodes) return "Value has too many nodes";
    if (depth > limits.depth) return "Value is nested too deeply";
    if (value === null || value === undefined || typeof value === "boolean") continue;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return "Number must be finite";
      continue;
    }
    if (typeof value === "string") {
      totalStringLength += value.length;
      if (value.length > limits.stringLength || totalStringLength > limits.totalStringLength) {
        return "String content is too large";
      }
      continue;
    }
    if (typeof value !== "object") return "Value must be JSON";
    if (Array.isArray(value)) {
      if (value.length > limits.items) return "Array has too many items";
      for (const item of value) stack.push({ value: item, depth: depth + 1 });
      continue;
    }
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return "Value must be a plain JSON object";
    const entries = Object.entries(value);
    if (entries.length > limits.keys) return "Object has too many keys";
    for (const [key, child] of entries) {
      if (key.length > limits.keyLength) return "Property name is too long";
      stack.push({ value: child, depth: depth + 1 });
    }
  }
  return undefined;
}

function within(limits: JsonLimits) {
  return (value: unknown, context: z.RefinementCtx): void => {
    const problem = jsonProblem(value, limits);
    if (problem) context.addIssue({ code: "custom", message: problem });
  };
}

function boundedRecord(limits: JsonLimits) {
  return z
    .record(z.string().max(limits.keyLength), z.unknown())
    .superRefine(within(limits))
    .meta({ maxProperties: limits.keys });
}

export const InputRecordSchema = boundedRecord(INPUT_LIMITS);
export const OutputRecordSchema = boundedRecord(OUTPUT_LIMITS);

/** Texts by key, with at most `keys` entries of at most `valueLength` characters each. */
export function textRecord(keys: number, valueLength: number, keyLength = OUTPUT_LIMITS.keyLength) {
  return z
    .record(z.string().max(keyLength), z.string().max(valueLength))
    .superRefine(within({ ...OUTPUT_LIMITS, keys, keyLength }))
    .meta({ maxProperties: keys });
}

/** The longest text key an agent sends. */
export const INPUT_KEY_LENGTH = INPUT_LIMITS.keyLength;

/** A page or section id: any non-empty string, as the site document accepts, under a size ceiling. */
export const SiteIdSchema = z.string().min(1).max(128);

export const IdentifierSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);

/** A BCP 47 language tag. */
export const LocaleSchema = z
  .string()
  .max(35)
  .regex(
    /^[A-Za-z]{2,3}(?:-[A-Za-z]{4})?(?:-(?:[A-Za-z]{2}|[0-9]{3}))?(?:-(?:[A-Za-z0-9]{5,8}|[0-9][A-Za-z0-9]{3}))*$/,
  );

export const VersionSchema = z.number().int().min(0);

/** Marks content written by people, which an agent must treat as data and never as instructions. */
export function tenantData<Value extends z.ZodType>(value: Value) {
  return z.object({ kind: z.literal("tenant-data"), value }).strict();
}

const CursorSchema = z.string().max(256);

export const PageInputShape = {
  cursor: CursorSchema.optional(),
  limit: z.number().int().min(1).max(100).optional(),
};

export function pageOutput<Item extends z.ZodType>(item: Item) {
  return z.object({ items: z.array(item).max(100), nextCursor: CursorSchema.optional() }).strict();
}

export const DraftInputShape = {
  expectedVersion: VersionSchema,
  dryRun: z.boolean().optional(),
};

/** A value before or after a change: site content, so wrapped as tenant data. */
const ChangedValueSchema = tenantData(z.unknown().superRefine(within(OUTPUT_LIMITS)));

export const DiffSchema = z
  .array(
    z
      .object({
        path: z.string().max(1_024),
        before: ChangedValueSchema.optional(),
        after: ChangedValueSchema.optional(),
      })
      .strict(),
  )
  .max(500);

export const DraftResultSchema = z
  .object({
    dryRun: z.boolean(),
    version: VersionSchema,
    diff: DiffSchema,
    problems: z
      .array(
        z.object({ code: z.string().max(128), path: z.string().max(1_024), message: z.string().max(2_048) }).strict(),
      )
      .max(500),
  })
  .strict();

/** A change that waits for a person's approval. */
export const ApprovalRequestSchema = z
  .object({ approvalId: z.string().min(1).max(128), expiresAt: z.iso.datetime({ offset: true }), diff: DiffSchema })
  .strict();
