/**
 * Compile-time and runtime checks that the behavior kinds share one vocabulary.
 */
import { describe, expect, expectTypeOf, it } from "vitest";
import { BehaviorTypeSchema, type BehaviorType } from "../../src/registry/index.js";
import {
  dispatchBehavior,
  STATIC_BEHAVIOR_KINDS,
  type BehaviorEnvironment,
  type BehaviorPayload,
} from "../../src/behaviors/index.js";

describe("behavior kinds", () => {
  it("keeps the environment and payload keyed by BehaviorType", () => {
    expectTypeOf<keyof BehaviorEnvironment>().toEqualTypeOf<BehaviorType>();
    expectTypeOf<BehaviorPayload["kind"]>().toEqualTypeOf<BehaviorType>();
  });

  it("knows every BehaviorType at dispatch", async () => {
    for (const kind of BehaviorTypeSchema.options) {
      const result = await dispatchBehavior({ kind } as unknown as BehaviorPayload, {});

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.message.startsWith("Unknown behavior kind")).toBe(false);
      }
    }
  });

  it("rejects a kind outside BehaviorType", async () => {
    const result = await dispatchBehavior({ kind: "not-a-kind" } as unknown as BehaviorPayload, {});

    expect(result).toMatchObject({ ok: false, error: { code: "UNSUPPORTED_KIND" } });
    if (!result.ok) {
      expect(result.error.message.startsWith("Unknown behavior kind")).toBe(true);
    }
  });

  it("lists only BehaviorType values as static kinds", () => {
    for (const kind of STATIC_BEHAVIOR_KINDS) {
      expect(BehaviorTypeSchema.options).toContain(kind);
    }
  });
});
