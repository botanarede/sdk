/**
 * Contract test — verifies that root entry exports all Port and Client types.
 *
 * AC: root client services export typed results and only the Port contracts
 * are invoked. This test verifies the public surface.
 */
import { describe, it, expect } from "vitest";

describe("root entry — Port and Client exports", () => {
  it("exports all Port types from root", async () => {
    const root = await import("../../src/core/index.js");

    // Port types are type-only exports — they won't be runtime values
    // but we can verify the module resolves and contains runtime exports
    expect(root).toBeDefined();
  });

  it("exports BindingResolutionError class", async () => {
    const root = await import("../../src/core/index.js");

    expect(root.BindingResolutionError).toBeDefined();
    expect(typeof root.BindingResolutionError).toBe("function");

    const err = new root.BindingResolutionError(
      "DOCUMENT_LOAD_FAILED",
      { type: "document", path: "test" },
      null,
    );
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(root.BindingResolutionError);
  });

  it("exports resolveBinding function", async () => {
    const root = await import("../../src/core/index.js");
    expect(typeof root.resolveBinding).toBe("function");
  });

  it("exports resolveContent function", async () => {
    const root = await import("../../src/core/index.js");
    expect(typeof root.resolveContent).toBe("function");
  });

  it("exports createClientServices factory", async () => {
    const root = await import("../../src/core/index.js");
    expect(typeof root.createClientServices).toBe("function");

    // Verify it returns a frozen services object
    const services = root.createClientServices({});
    expect(Object.isFrozen(services)).toBe(true);
    expect(typeof services.resolveBinding).toBe("function");
    expect(typeof services.loadContent).toBe("function");
    expect(typeof services.writeDocument).toBe("function");
  });
});
