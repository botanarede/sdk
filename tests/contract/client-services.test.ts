/**
 * Tests for createClientServices — framework-independent service factory.
 *
 * Verifies:
 * - Services are frozen (immutable)
 * - Only Port contracts are invoked (no side imports)
 * - Correct delegation to binding service
 * - Error wrapping for missing ports
 * - Write operations through Database Port
 * - Deep-copy of caller-owned inputs
 * - BindingResolutionError construction is centralized in binding-service
 */
import { describe, it, expect, vi } from "vitest";
import {
  createClientServices,
  BindingResolutionError,
} from "../../src/client/index.js";
import type { DatabasePort, ContentPort } from "../../src/contracts/ports/index.js";
import type { DataBinding } from "../../src/schema/index.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createMockDatabasePort(overrides?: Partial<DatabasePort>): DatabasePort {
  return {
    getDocument: vi.fn().mockResolvedValue(null),
    queryCollection: vi.fn().mockResolvedValue([]),
    writeDocument: vi.fn().mockResolvedValue(undefined),
    deleteDocument: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function createMockContentPort(overrides?: Partial<ContentPort>): ContentPort {
  return {
    loadContent: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// createClientServices
// ---------------------------------------------------------------------------

describe("createClientServices", () => {
  it("returns a frozen object", () => {
    const services = createClientServices({});
    expect(Object.isFrozen(services)).toBe(true);
  });

  it("has all expected methods", () => {
    const services = createClientServices({});
    expect(typeof services.resolveBinding).toBe("function");
    expect(typeof services.loadContent).toBe("function");
    expect(typeof services.writeDocument).toBe("function");
  });
});

// ---------------------------------------------------------------------------
// ClientServices.resolveBinding
// ---------------------------------------------------------------------------

describe("ClientServices.resolveBinding", () => {
  it("delegates document binding to DatabasePort.getDocument", async () => {
    const mockDb = createMockDatabasePort({
      getDocument: vi.fn().mockResolvedValue({ title: "Menu" }),
    });
    const services = createClientServices({ database: mockDb });

    const binding: DataBinding = {
      type: "document",
      path: "tenants/abc/menus/lunch",
      publicRead: true,
    };

    const result = await services.resolveBinding(binding);
    expect(result).toEqual({ title: "Menu" });
    expect(mockDb.getDocument).toHaveBeenCalledWith("tenants/abc/menus/lunch");
  });

  it("delegates collection binding to DatabasePort.queryCollection", async () => {
    const items = [{ id: "1" }, { id: "2" }];
    const mockDb = createMockDatabasePort({
      queryCollection: vi.fn().mockResolvedValue(items),
    });
    const services = createClientServices({ database: mockDb });

    const binding: DataBinding = {
      type: "collection",
      path: "tenants/abc/events",
      query: { limit: 10, orderBy: "date", orderDirection: "asc" },
      publicRead: true,
    };

    const result = await services.resolveBinding(binding);
    expect(result).toEqual(items);
    expect(mockDb.queryCollection).toHaveBeenCalledWith("tenants/abc/events", {
      limit: 10,
      orderBy: "date",
      orderDirection: "asc",
      where: undefined,
    });
  });

  it("returns null for missing document (contractual absence)", async () => {
    const mockDb = createMockDatabasePort({
      getDocument: vi.fn().mockResolvedValue(null),
    });
    const services = createClientServices({ database: mockDb });

    const binding: DataBinding = {
      type: "document",
      path: "missing/doc",
      publicRead: true,
    };

    const result = await services.resolveBinding(binding);
    expect(result).toBeNull();
  });

  it("throws BindingResolutionError on provider failure", async () => {
    const providerError = new Error("Network timeout");
    const mockDb = createMockDatabasePort({
      getDocument: vi.fn().mockRejectedValue(providerError),
    });
    const services = createClientServices({ database: mockDb });

    const binding: DataBinding = {
      type: "document",
      path: "tenants/abc/doc",
      publicRead: true,
    };

    await expect(services.resolveBinding(binding)).rejects.toThrow(
      BindingResolutionError,
    );
  });

  it("only invokes Port contracts — no other side effects", async () => {
    const mockDb = createMockDatabasePort({
      getDocument: vi.fn().mockResolvedValue({ x: 1 }),
    });
    const mockContent = createMockContentPort();
    const services = createClientServices({
      database: mockDb,
      content: mockContent,
    });

    const binding: DataBinding = {
      type: "document",
      path: "tenants/abc/x",
      publicRead: true,
    };

    await services.resolveBinding(binding);

    // Only getDocument was called, not loadContent or other methods
    expect(mockDb.getDocument).toHaveBeenCalledTimes(1);
    expect(mockDb.queryCollection).not.toHaveBeenCalled();
    expect(mockDb.writeDocument).not.toHaveBeenCalled();
    expect(mockContent.loadContent).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// ClientServices.loadContent
// ---------------------------------------------------------------------------

describe("ClientServices.loadContent", () => {
  it("delegates to ContentPort.loadContent", async () => {
    const mockContent = createMockContentPort({
      loadContent: vi.fn().mockResolvedValue({
        content: "<p>Hello</p>",
        metadata: { format: "html" },
      }),
    });
    const services = createClientServices({ content: mockContent });

    const result = await services.loadContent("pages/hello");
    expect(result).toEqual({
      content: "<p>Hello</p>",
      metadata: { format: "html" },
    });
    expect(mockContent.loadContent).toHaveBeenCalledWith("pages/hello");
  });

  it("returns null for missing content", async () => {
    const mockContent = createMockContentPort({
      loadContent: vi.fn().mockResolvedValue(null),
    });
    const services = createClientServices({ content: mockContent });

    const result = await services.loadContent("missing");
    expect(result).toBeNull();
  });

  it("throws BindingResolutionError when no ContentPort provided", async () => {
    const services = createClientServices({});

    await expect(services.loadContent("any/path")).rejects.toMatchObject({
      code: "CONTENT_LOAD_FAILED",
      bindingContext: { path: "any/path" },
    });
  });

  it("throws BindingResolutionError on provider failure", async () => {
    const providerError = new Error("Storage error");
    const mockContent = createMockContentPort({
      loadContent: vi.fn().mockRejectedValue(providerError),
    });
    const services = createClientServices({ content: mockContent });

    await expect(services.loadContent("pages/broken")).rejects.toMatchObject({
      code: "CONTENT_LOAD_FAILED",
      cause: providerError,
    });
  });
});

// ---------------------------------------------------------------------------
// ClientServices.writeDocument
// ---------------------------------------------------------------------------

describe("ClientServices.writeDocument", () => {
  it("delegates to DatabasePort.writeDocument", async () => {
    const mockDb = createMockDatabasePort({
      writeDocument: vi.fn().mockResolvedValue(undefined),
    });
    const services = createClientServices({ database: mockDb });

    await services.writeDocument("tenants/abc/data/x", { value: 42 });
    expect(mockDb.writeDocument).toHaveBeenCalledWith("tenants/abc/data/x", {
      value: 42,
    });
  });

  it("throws BindingResolutionError when no DatabasePort provided", async () => {
    const services = createClientServices({});

    await expect(
      services.writeDocument("path", { x: 1 }),
    ).rejects.toMatchObject({
      code: "WRITE_FAILED",
    });
  });

  it("throws BindingResolutionError on provider failure", async () => {
    const providerError = new Error("Write permission denied");
    const mockDb = createMockDatabasePort({
      writeDocument: vi.fn().mockRejectedValue(providerError),
    });
    const services = createClientServices({ database: mockDb });

    await expect(
      services.writeDocument("tenants/abc/blocked", { x: 1 }),
    ).rejects.toMatchObject({
      code: "WRITE_FAILED",
      bindingContext: { path: "tenants/abc/blocked" },
      cause: providerError,
    });
  });

  it("passes sectionId in error context when provided", async () => {
    const services = createClientServices({});

    await expect(
      services.writeDocument("path", {}, { sectionId: "contact" }),
    ).rejects.toMatchObject({
      bindingContext: { sectionId: "contact" },
    });
  });

  it("deep-copies data before passing to adapter", async () => {
    const receivedData: Record<string, unknown>[] = [];
    const mockDb = createMockDatabasePort({
      writeDocument: vi.fn().mockImplementation((_path, data) => {
        receivedData.push(data as Record<string, unknown>);
        return Promise.resolve();
      }),
    });
    const services = createClientServices({ database: mockDb });

    const callerData = { nested: { value: "original" }, items: [1, 2, 3] };
    await services.writeDocument("path", callerData);

    // Adapter received a copy — mutating it should not affect caller
    receivedData[0]!.nested = "mutated";
    (receivedData[0]!.items as number[]).push(4);

    expect(callerData.nested).toEqual({ value: "original" });
    expect(callerData.items).toEqual([1, 2, 3]);
  });

  it("hostile adapter mutating received data does not affect caller", async () => {
    const mockDb = createMockDatabasePort({
      writeDocument: vi.fn().mockImplementation((_path, data) => {
        // Hostile adapter mutates the received data
        (data as Record<string, unknown>).injected = "malicious";
        (data as Record<string, unknown>).nested = null;
        return Promise.resolve();
      }),
    });
    const services = createClientServices({ database: mockDb });

    const callerData = { nested: { deep: true }, safe: "value" };
    await services.writeDocument("path", callerData);

    // Caller's original data is untouched
    expect(callerData).toEqual({ nested: { deep: true }, safe: "value" });
    expect((callerData as Record<string, unknown>).injected).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Structural: BindingResolutionError centralization
// ---------------------------------------------------------------------------

describe("BindingResolutionError centralization", () => {
  it("client-services.ts does not directly construct BindingResolutionError", async () => {
    const { readFile } = await import("node:fs/promises");
    const source = await readFile(
      new URL("../../src/client/client-services.ts", import.meta.url),
      "utf-8",
    );
    expect(source).not.toContain("new BindingResolutionError");
    expect(source).not.toMatch(
      /import.*BindingResolutionError.*from.*binding-resolution-error/,
    );
  });
});
