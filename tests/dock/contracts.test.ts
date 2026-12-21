import { describe, expect, it } from "vitest";
import {
  DOCK_ERROR_CODES,
  DockErrorCodeSchema,
  DockRunInputSchema,
  DockTraceIntentSchema,
  DockTraceLatencySchema,
  DockTraceReplySchema,
  DockTraceSchema,
  DockTraceStepSchema,
  DockUnitKindSchema,
  DockUnitSchema,
  DockUnitStatusSchema,
} from "../../src/dock/index.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";

const validUnit = { id: "unit-1", label: "Unit one", kind: "agent", status: "ready" } as const;
const validRunInput = { unitId: "unit-1", sessionId: SESSION_ID, text: "Hello" } as const;
const validStep = { state: "received", outcome: "ok", ms: 1 } as const;
const validIntent = { name: "schedule", confidence: 0.9 } as const;
const validLatency = { total: 42, model: 21 } as const;
const validReply = { text: "Synthetic reply" } as const;
const validTrace = {
  steps: [validStep],
  intent: validIntent,
  latencyMs: validLatency,
  fallback: false,
  reply: validReply,
} as const;

const OBJECT_CASES = [
  ["DockUnit", DockUnitSchema, validUnit],
  ["DockRunInput", DockRunInputSchema, validRunInput],
  ["DockTraceStep", DockTraceStepSchema, validStep],
  ["DockTraceIntent", DockTraceIntentSchema, validIntent],
  ["DockTraceLatency", DockTraceLatencySchema, validLatency],
  ["DockTraceReply", DockTraceReplySchema, validReply],
  ["DockTrace", DockTraceSchema, validTrace],
] as const;

const FORBIDDEN_KEY = /credential|url|tenant|provider|token|secret|password|auth|api[-_]?key/i;

describe("dock contract schemas", () => {
  it("exposes the closed error-code set", () => {
    expect([...DOCK_ERROR_CODES]).toEqual([
      "not_configured",
      "unavailable",
      "timeout",
      "rate_limited",
      "invalid_input",
      "forbidden",
    ]);
    expect(DockErrorCodeSchema.safeParse("not_found").success).toBe(false);
    for (const code of DOCK_ERROR_CODES) {
      expect(DockErrorCodeSchema.safeParse(code).success).toBe(true);
    }
  });

  it("accepts the D4 unit kinds and statuses", () => {
    expect(DockUnitKindSchema.options).toEqual(["agent", "chatbot", "model"]);
    expect(DockUnitStatusSchema.options).toEqual(["ready", "not_configured", "unavailable"]);
    expect(DockUnitSchema.safeParse(validUnit).success).toBe(true);
  });

  it("rejects extra keys on every object schema", () => {
    for (const [name, schema, fixture] of OBJECT_CASES) {
      expect(schema.safeParse(fixture).success, name).toBe(true);
      expect(schema.safeParse({ ...fixture, extra: "x" }).success, name).toBe(false);
    }
  });

  it("walks every schema key and finds no credential, URL, tenant or provider field", () => {
    for (const [name, schema] of OBJECT_CASES) {
      for (const key of Object.keys(schema.shape)) {
        expect(key, `${name}.${key}`).not.toMatch(FORBIDDEN_KEY);
      }
    }
  });

  it("rejects invalid unit identifiers", () => {
    expect(DockUnitSchema.safeParse({ ...validUnit, id: "" }).success).toBe(false);
    expect(DockUnitSchema.safeParse({ ...validUnit, id: "a".repeat(65) }).success).toBe(false);
    expect(DockUnitSchema.safeParse({ ...validUnit, id: "Uppercase" }).success).toBe(false);
    expect(DockUnitSchema.safeParse({ ...validUnit, id: "with space" }).success).toBe(false);
    expect(DockUnitSchema.safeParse({ ...validUnit, id: "with_underscore" }).success).toBe(false);
    expect(DockUnitSchema.safeParse({ ...validUnit, id: "a".repeat(64) }).success).toBe(true);
  });

  it("rejects a non-uuid session id", () => {
    expect(DockRunInputSchema.safeParse({ ...validRunInput, sessionId: "session-1" }).success).toBe(false);
  });

  it("trims text and rejects empty or over-long text", () => {
    const parsed = DockRunInputSchema.parse({ ...validRunInput, text: "  hello  " });
    expect(parsed.text).toBe("hello");
    expect(DockRunInputSchema.safeParse({ ...validRunInput, text: "   " }).success).toBe(false);
    expect(DockRunInputSchema.safeParse({ ...validRunInput, text: "a".repeat(1000) }).success).toBe(true);
    expect(DockRunInputSchema.safeParse({ ...validRunInput, text: "a".repeat(1001) }).success).toBe(false);
  });

  it("accepts 32 steps and rejects 33", () => {
    const steps = Array.from({ length: 32 }, () => ({ ...validStep }));
    expect(DockTraceSchema.safeParse({ ...validTrace, steps }).success).toBe(true);
    expect(DockTraceSchema.safeParse({ ...validTrace, steps: [...steps, validStep] }).success).toBe(false);
  });

  it("rejects negative or fractional durations", () => {
    expect(DockTraceStepSchema.safeParse({ ...validStep, ms: -1 }).success).toBe(false);
    expect(DockTraceStepSchema.safeParse({ ...validStep, ms: 1.5 }).success).toBe(false);
    expect(DockTraceLatencySchema.safeParse({ total: -1 }).success).toBe(false);
    expect(DockTraceLatencySchema.safeParse({ total: 1.5 }).success).toBe(false);
  });

  it("rejects confidence outside 0..1", () => {
    expect(DockTraceIntentSchema.safeParse({ ...validIntent, confidence: -0.1 }).success).toBe(false);
    expect(DockTraceIntentSchema.safeParse({ ...validIntent, confidence: 1.1 }).success).toBe(false);
  });

  it("rejects reply text over 2000 characters", () => {
    expect(DockTraceSchema.safeParse({ ...validTrace, reply: { text: "a".repeat(2000) } }).success).toBe(true);
    expect(DockTraceSchema.safeParse({ ...validTrace, reply: { text: "a".repeat(2001) } }).success).toBe(false);
  });

  it("accepts a minimal trace without intent or model latency", () => {
    expect(
      DockTraceSchema.safeParse({
        steps: [validStep],
        latencyMs: { total: 1 },
        fallback: false,
        reply: { text: "" },
      }).success,
    ).toBe(true);
  });
});
