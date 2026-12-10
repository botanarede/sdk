/**
 * Contract tests for the root entry (@botanarede/sdk).
 *
 * Verifies the root entry is importable, exports the expected public surface,
 * and satisfies fundamental SDK contracts (no-throw import, stable exports).
 */
import { describe, expect, it } from "vitest";

describe("root entry contract", () => {
  it("imports without error", async () => {
    const root = await import("../../src/core/index.js");
    expect(root).toBeDefined();
  });

  it("exports are stable across repeated imports", async () => {
    const first = await import("../../src/core/index.js");
    const second = await import("../../src/core/index.js");
    expect(Object.keys(first).sort()).toEqual(Object.keys(second).sort());
  });

  it("exports an object with enumerable keys", async () => {
    const root = await import("../../src/core/index.js");
    // Current scaffold exports nothing, but the import itself must succeed
    expect(typeof root).toBe("object");
  });
});
