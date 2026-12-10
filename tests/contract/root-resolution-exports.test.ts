/**
 * Contract tests verifying resolution-related exports from the root entry.
 */
import { describe, it, expect } from "vitest";

describe("root resolution exports", () => {
  it("exports resolve function", async () => {
    const root = await import("../../src/core/index.js");
    expect(typeof root.resolve).toBe("function");
  });

  it("exports resolveToken function", async () => {
    const root = await import("../../src/core/index.js");
    expect(typeof root.resolveToken).toBe("function");
  });

  it("resolve function accepts config, route, registry, and options", async () => {
    const root = await import("../../src/core/index.js");
    // resolve(config, route, registry?, options?) — 2 required params
    expect(root.resolve.length).toBeGreaterThanOrEqual(2);
  });

  it("resolveToken function has arity 2", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.resolveToken.length).toBe(2);
  });
});
