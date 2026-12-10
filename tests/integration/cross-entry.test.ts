/**
 * Integration tests demonstrating cross-entry composition.
 *
 * These tests verify that multiple SDK entries can be imported together
 * without conflicts. The API implementation entries live outside the SDK; contracts and operations take their place here.
 */
import { describe, expect, it } from "vitest";

describe("cross-entry composition", () => {
  it("imports root and react entries together without conflict", async () => {
    const root = await import("../../src/core/index.js");
    const react = await import("../../src/react/index.js");

    expect(root).toBeDefined();
    expect(react).toBeDefined();
    // Both modules resolve to distinct namespaces
    expect(root).not.toBe(react);
  });

  it("imports root and contracts entries together without conflict", async () => {
    const root = await import("../../src/core/index.js");
    const server = await import("../../src/contracts/index.js");

    expect(root).toBeDefined();
    expect(server).toBeDefined();
    expect(root).not.toBe(server);
  });

  it("imports root and operations entries together without conflict", async () => {
    const root = await import("../../src/core/index.js");
    const firebase = await import("../../src/operations/index.js");

    expect(root).toBeDefined();
    expect(firebase).toBeDefined();
    expect(root).not.toBe(firebase);
  });

  it("imports all four entries simultaneously", async () => {
    const [root, react, server, firebase] = await Promise.all([
      import("../../src/core/index.js"),
      import("../../src/react/index.js"),
      import("../../src/contracts/index.js"),
      import("../../src/operations/index.js"),
    ]);

    expect(root).toBeDefined();
    expect(react).toBeDefined();
    expect(server).toBeDefined();
    expect(firebase).toBeDefined();

    // All are distinct module namespaces
    const entries = [root, react, server, firebase];
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        expect(entries[i]).not.toBe(entries[j]);
      }
    }
  });
});
