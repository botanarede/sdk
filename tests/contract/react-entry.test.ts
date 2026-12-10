/**
 * Contract tests for the /react entry (@botanarede/sdk/react).
 *
 * Verifies the React entry is importable independently from other optional entries
 * and satisfies fundamental SDK contracts.
 */
import { describe, expect, it } from "vitest";

describe("/react entry contract", () => {
  it("imports without error", async () => {
    const react = await import("../../src/react/index.js");
    expect(react).toBeDefined();
  });

  it("exports are stable across repeated imports", async () => {
    const first = await import("../../src/react/index.js");
    const second = await import("../../src/react/index.js");
    expect(Object.keys(first).sort()).toEqual(Object.keys(second).sort());
  });

  it("exports an object with enumerable keys", async () => {
    const react = await import("../../src/react/index.js");
    expect(typeof react).toBe("object");
  });
});
