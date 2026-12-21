import { z } from "zod";

/** Closed error-code set shared by every dock data source. */
export const DOCK_ERROR_CODES = [
  "not_configured",
  "unavailable",
  "timeout",
  "rate_limited",
  "invalid_input",
  "forbidden",
] as const;

export type DockErrorCode = (typeof DOCK_ERROR_CODES)[number];

export const DockErrorCodeSchema = z.enum(DOCK_ERROR_CODES);

export const DockUnitKindSchema = z.enum(["agent", "chatbot", "model"]);
export type DockUnitKind = z.infer<typeof DockUnitKindSchema>;

export const DockUnitStatusSchema = z.enum(["ready", "not_configured", "unavailable"]);
export type DockUnitStatus = z.infer<typeof DockUnitStatusSchema>;

export const DockUnitIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9-]+$/);

export const DockUnitSchema = z
  .object({
    id: DockUnitIdSchema,
    label: z.string().min(1).max(80),
    kind: DockUnitKindSchema,
    status: DockUnitStatusSchema,
  })
  .strict();
export type DockUnit = z.infer<typeof DockUnitSchema>;

export const DockRunInputSchema = z
  .object({
    unitId: DockUnitIdSchema,
    sessionId: z.string().uuid(),
    text: z.string().trim().min(1).max(1000),
  })
  .strict();
export type DockRunInput = z.infer<typeof DockRunInputSchema>;

export const DockTraceStepOutcomeSchema = z.enum(["ok", "refused", "error", "skipped"]);
export type DockTraceStepOutcome = z.infer<typeof DockTraceStepOutcomeSchema>;

const DockMillisecondsSchema = z.number().int().min(0);
const DockStateSchema = z.string().min(1).max(40);
const DockCapabilitySchema = z.string().min(1).max(40);

export const DockTraceStepSchema = z
  .object({
    state: DockStateSchema,
    capability: DockCapabilitySchema.optional(),
    outcome: DockTraceStepOutcomeSchema,
    ms: DockMillisecondsSchema,
  })
  .strict();
export type DockTraceStep = z.infer<typeof DockTraceStepSchema>;

export const DockTraceIntentSchema = z
  .object({
    name: z.string().min(1).max(40),
    confidence: z.number().min(0).max(1),
  })
  .strict();
export type DockTraceIntent = z.infer<typeof DockTraceIntentSchema>;

export const DockTraceLatencySchema = z
  .object({
    total: DockMillisecondsSchema,
    model: DockMillisecondsSchema.optional(),
  })
  .strict();
export type DockTraceLatency = z.infer<typeof DockTraceLatencySchema>;

export const DockTraceReplySchema = z
  .object({
    text: z.string().max(2000),
  })
  .strict();
export type DockTraceReply = z.infer<typeof DockTraceReplySchema>;

export const DockTraceSchema = z
  .object({
    steps: z.array(DockTraceStepSchema).max(32),
    intent: DockTraceIntentSchema.optional(),
    latencyMs: DockTraceLatencySchema,
    fallback: z.boolean(),
    reply: DockTraceReplySchema,
  })
  .strict();
export type DockTrace = z.infer<typeof DockTraceSchema>;

export type DockListUnitsResult = { kind: "ok"; units: DockUnit[] } | { kind: "error"; code: DockErrorCode };

export type DockRunResult = { kind: "ok"; trace: DockTrace } | { kind: "error"; code: DockErrorCode };

/**
 * Browser-side data source for the dock. Implementations answer with a typed result and never
 * throw for a server answer. The port carries no transport, credential or platform detail.
 */
export interface DockDataSourcePort {
  listUnits(signal?: AbortSignal): Promise<DockListUnitsResult>;
  run(input: DockRunInput, signal?: AbortSignal): Promise<DockRunResult>;
}
