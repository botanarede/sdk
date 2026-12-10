/**
 * Tests verifying that the root entry point exports DTO projection functions and types.
 */
import { describe, expect, it } from "vitest";

describe("root entry DTO projection exports", () => {
  it("exports projectPublic function", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.projectPublic).toBeDefined();
    expect(typeof root.projectPublic).toBe("function");
  });

  it("exports projectAdmin function", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.projectAdmin).toBeDefined();
    expect(typeof root.projectAdmin).toBe("function");
  });
});
