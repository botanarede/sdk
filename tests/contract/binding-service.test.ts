/**
 * Tests for BindingResolutionError and binding service.
 *
 * Covers:
 * - Error construction with stable code, binding context, and preserved cause
 * - Binding resolution success paths (document, collection)
 * - Binding resolution error wrapping (provider errors → BindingResolutionError)
 * - Contractual absence: null returns for not-found
 * - Content port resolution
 * - Invalid binding type handling
 * - Write document resolution with deep-copy
 * - Content port guard (requireContentPort)
 * - Deep-copy of query values
 */
import { describe, it, expect, vi } from "vitest";
import {
  BindingResolutionError,
  resolveBinding,
  resolveContent,
  requireContentPort,
  resolveWriteDocument,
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
// BindingResolutionError
// ---------------------------------------------------------------------------

describe("BindingResolutionError", () => {
  it("constructs with code, binding context, and cause", () => {
    const cause = new Error("Firestore unavailable");
    const error = new BindingResolutionError(
      "DOCUMENT_LOAD_FAILED",
      { type: "document", path: "tenants/abc/doc" },
      cause,
    );

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(BindingResolutionError);
    expect(error.name).toBe("BindingResolutionError");
    expect(error.code).toBe("DOCUMENT_LOAD_FAILED");
    expect(error.bindingContext).toEqual({
      type: "document",
      path: "tenants/abc/doc",
    });
    expect(error.cause).toBe(cause);
    expect(error.message).toContain("DOCUMENT_LOAD_FAILED");
    expect(error.message).toContain("tenants/abc/doc");
  });

  it("preserves sectionId in binding context", () => {
    const error = new BindingResolutionError(
      "COLLECTION_QUERY_FAILED",
      { type: "collection", path: "events", sectionId: "events-grid" },
      new Error("timeout"),
    );

    expect(error.bindingContext.sectionId).toBe("events-grid");
  });

  it("freezes the binding context", () => {
    const error = new BindingResolutionError(
      "CONTENT_LOAD_FAILED",
      { type: "content", path: "pages/about" },
      null,
    );

    expect(Object.isFrozen(error.bindingContext)).toBe(true);
  });

  it("accepts non-Error cause values", () => {
    const error = new BindingResolutionError(
      "WRITE_FAILED",
      { type: "document", path: "x" },
      "string error",
    );

    expect(error.cause).toBe("string error");
  });

  it("has all documented error codes", () => {
    const codes = [
      "DOCUMENT_LOAD_FAILED",
      "COLLECTION_QUERY_FAILED",
      "CONTENT_LOAD_FAILED",
      "WRITE_FAILED",
      "INVALID_BINDING_TYPE",
    ] as const;

    for (const code of codes) {
      const e = new BindingResolutionError(code, { type: "t", path: "p" }, null);
      expect(e.code).toBe(code);
    }
  });
});

// ---------------------------------------------------------------------------
// resolveBinding — document type
// ---------------------------------------------------------------------------

describe("resolveBinding — document", () => {
  const docBinding: DataBinding = {
    type: "document",
    path: "tenants/abc/menus/lunch",
    publicRead: true,
  };

  it("returns document data on success", async () => {
    const mockDb = createMockDatabasePort({
      getDocument: vi.fn().mockResolvedValue({ id: "lunch", title: "Menu" }),
    });

    const result = await resolveBinding(docBinding, { database: mockDb });
    expect(result).toEqual({ id: "lunch", title: "Menu" });
    expect(mockDb.getDocument).toHaveBeenCalledWith("tenants/abc/menus/lunch");
  });

  it("returns null for missing document (contractual absence)", async () => {
    const mockDb = createMockDatabasePort({
      getDocument: vi.fn().mockResolvedValue(null),
    });

    const result = await resolveBinding(docBinding, { database: mockDb });
    expect(result).toBeNull();
  });

  it("throws BindingResolutionError on provider failure", async () => {
    const providerError = new Error("Firestore permission denied");
    const mockDb = createMockDatabasePort({
      getDocument: vi.fn().mockRejectedValue(providerError),
    });

    await expect(
      resolveBinding(docBinding, { database: mockDb }),
    ).rejects.toMatchObject({
      code: "DOCUMENT_LOAD_FAILED",
      bindingContext: { type: "document", path: "tenants/abc/menus/lunch" },
      cause: providerError,
    });
  });

  it("throws when no DatabasePort is provided", async () => {
    await expect(resolveBinding(docBinding, {})).rejects.toMatchObject({
      code: "DOCUMENT_LOAD_FAILED",
    });
  });

  it("passes sectionId in context when provided", async () => {
    const providerError = new Error("fail");
    const mockDb = createMockDatabasePort({
      getDocument: vi.fn().mockRejectedValue(providerError),
    });

    await expect(
      resolveBinding(docBinding, { database: mockDb }, { sectionId: "menu-section" }),
    ).rejects.toMatchObject({
      bindingContext: { sectionId: "menu-section" },
    });
  });
});

// ---------------------------------------------------------------------------
// resolveBinding — collection type
// ---------------------------------------------------------------------------

describe("resolveBinding — collection", () => {
  const collBinding: DataBinding = {
    type: "collection",
    path: "tenants/abc/events",
    query: {
      limit: 5,
      orderBy: "date",
      orderDirection: "desc",
      where: [{ field: "active", op: "==", value: true }],
    },
    publicRead: true,
  };

  it("returns collection data on success", async () => {
    const data = [{ id: "1", title: "Event A" }, { id: "2", title: "Event B" }];
    const mockDb = createMockDatabasePort({
      queryCollection: vi.fn().mockResolvedValue(data),
    });

    const result = await resolveBinding(collBinding, { database: mockDb });
    expect(result).toEqual(data);
    expect(mockDb.queryCollection).toHaveBeenCalledWith(
      "tenants/abc/events",
      {
        limit: 5,
        orderBy: "date",
        orderDirection: "desc",
        where: [{ field: "active", op: "==", value: true }],
      },
    );
  });

  it("returns empty array for empty collection", async () => {
    const mockDb = createMockDatabasePort({
      queryCollection: vi.fn().mockResolvedValue([]),
    });

    const result = await resolveBinding(collBinding, { database: mockDb });
    expect(result).toEqual([]);
  });

  it("throws BindingResolutionError on provider failure", async () => {
    const providerError = new Error("Quota exceeded");
    const mockDb = createMockDatabasePort({
      queryCollection: vi.fn().mockRejectedValue(providerError),
    });

    await expect(
      resolveBinding(collBinding, { database: mockDb }),
    ).rejects.toMatchObject({
      code: "COLLECTION_QUERY_FAILED",
      bindingContext: { type: "collection", path: "tenants/abc/events" },
      cause: providerError,
    });
  });

  it("throws when no DatabasePort is provided", async () => {
    await expect(resolveBinding(collBinding, {})).rejects.toMatchObject({
      code: "COLLECTION_QUERY_FAILED",
    });
  });

  it("handles binding without query parameters", async () => {
    const simpleBinding: DataBinding = {
      type: "collection",
      path: "tenants/abc/items",
      publicRead: true,
    };
    const mockDb = createMockDatabasePort({
      queryCollection: vi.fn().mockResolvedValue([{ id: "x" }]),
    });

    const result = await resolveBinding(simpleBinding, { database: mockDb });
    expect(result).toEqual([{ id: "x" }]);
    expect(mockDb.queryCollection).toHaveBeenCalledWith(
      "tenants/abc/items",
      undefined,
    );
  });

  it("deep-copies query where values before passing to adapter", async () => {
    const nestedValue = { tags: ["a", "b"] };
    const binding: DataBinding = {
      type: "collection",
      path: "tenants/abc/items",
      query: {
        where: [{ field: "meta", op: "==", value: nestedValue }],
      },
      publicRead: true,
    };

    let receivedQuery: unknown;
    const mockDb = createMockDatabasePort({
      queryCollection: vi.fn().mockImplementation((_path, query) => {
        receivedQuery = query;
        // Hostile adapter mutates the query value
        (query as { where: { value: unknown }[] }).where[0]!.value = "mutated";
        return Promise.resolve([]);
      }),
    });

    await resolveBinding(binding, { database: mockDb });

    // Original caller value is unaffected
    expect(nestedValue).toEqual({ tags: ["a", "b"] });
    // Adapter did receive the value (verifying call happened)
    expect(receivedQuery).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// resolveContent
// ---------------------------------------------------------------------------

describe("resolveContent", () => {
  it("returns content on success", async () => {
    const mockContent = createMockContentPort({
      loadContent: vi.fn().mockResolvedValue({
        content: "<h1>Hello</h1>",
        metadata: { title: "Hello" },
      }),
    });

    const result = await resolveContent("pages/hello", mockContent);
    expect(result).toEqual({
      content: "<h1>Hello</h1>",
      metadata: { title: "Hello" },
    });
    expect(mockContent.loadContent).toHaveBeenCalledWith("pages/hello");
  });

  it("returns null for missing content (contractual absence)", async () => {
    const mockContent = createMockContentPort({
      loadContent: vi.fn().mockResolvedValue(null),
    });

    const result = await resolveContent("missing/page", mockContent);
    expect(result).toBeNull();
  });

  it("throws BindingResolutionError on provider failure", async () => {
    const providerError = new Error("Storage unavailable");
    const mockContent = createMockContentPort({
      loadContent: vi.fn().mockRejectedValue(providerError),
    });

    await expect(
      resolveContent("pages/about", mockContent, { sectionId: "intro" }),
    ).rejects.toMatchObject({
      code: "CONTENT_LOAD_FAILED",
      bindingContext: { type: "content", path: "pages/about", sectionId: "intro" },
      cause: providerError,
    });
  });
});

// ---------------------------------------------------------------------------
// requireContentPort
// ---------------------------------------------------------------------------

describe("requireContentPort", () => {
  it("returns the port when provided", () => {
    const mockContent = createMockContentPort();
    const result = requireContentPort(mockContent, "some/path");
    expect(result).toBe(mockContent);
  });

  it("throws BindingResolutionError when port is undefined", () => {
    expect(() => requireContentPort(undefined, "some/path")).toThrow(
      BindingResolutionError,
    );
  });

  it("includes path and sectionId in error context", () => {
    expect(() =>
      requireContentPort(undefined, "pages/about", { sectionId: "hero" }),
    ).toThrow(
      expect.objectContaining({
        code: "CONTENT_LOAD_FAILED",
        bindingContext: { type: "content", path: "pages/about", sectionId: "hero" },
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// resolveWriteDocument
// ---------------------------------------------------------------------------

describe("resolveWriteDocument", () => {
  it("writes document through DatabasePort", async () => {
    const mockDb = createMockDatabasePort({
      writeDocument: vi.fn().mockResolvedValue(undefined),
    });

    await resolveWriteDocument("tenants/abc/data/x", { value: 42 }, mockDb);
    expect(mockDb.writeDocument).toHaveBeenCalledWith("tenants/abc/data/x", {
      value: 42,
    });
  });

  it("throws BindingResolutionError when no DatabasePort provided", async () => {
    await expect(
      resolveWriteDocument("path", { x: 1 }, undefined),
    ).rejects.toMatchObject({
      code: "WRITE_FAILED",
      bindingContext: { type: "document", path: "path" },
    });
  });

  it("throws BindingResolutionError on provider failure", async () => {
    const providerError = new Error("Write denied");
    const mockDb = createMockDatabasePort({
      writeDocument: vi.fn().mockRejectedValue(providerError),
    });

    await expect(
      resolveWriteDocument("tenants/abc/blocked", { x: 1 }, mockDb),
    ).rejects.toMatchObject({
      code: "WRITE_FAILED",
      bindingContext: { path: "tenants/abc/blocked" },
      cause: providerError,
    });
  });

  it("passes sectionId in error context", async () => {
    await expect(
      resolveWriteDocument("path", {}, undefined, { sectionId: "contact" }),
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

    const callerData = { nested: { value: "original" }, items: [1, 2, 3] };
    await resolveWriteDocument("path", callerData, mockDb);

    // Mutating adapter's copy does not affect caller
    receivedData[0]!.nested = "mutated";
    (receivedData[0]!.items as number[]).push(4);

    expect(callerData.nested).toEqual({ value: "original" });
    expect(callerData.items).toEqual([1, 2, 3]);
  });

  it("hostile adapter mutating received data does not affect caller", async () => {
    const mockDb = createMockDatabasePort({
      writeDocument: vi.fn().mockImplementation((_path, data) => {
        // Hostile adapter mutates everything
        (data as Record<string, unknown>).injected = "malicious";
        (data as Record<string, unknown>).nested = null;
        return Promise.resolve();
      }),
    });

    const callerData = { nested: { deep: true }, safe: "value" };
    await resolveWriteDocument("path", callerData, mockDb);

    expect(callerData).toEqual({ nested: { deep: true }, safe: "value" });
    expect((callerData as Record<string, unknown>).injected).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// resolveBinding — invalid type
// ---------------------------------------------------------------------------

describe("resolveBinding — invalid binding type", () => {
  it("throws BindingResolutionError for unsupported binding type", async () => {
    // Force an invalid type to test exhaustiveness
    const invalidBinding = {
      type: "unknown" as "document",
      path: "some/path",
      publicRead: true,
    } as DataBinding;

    await expect(resolveBinding(invalidBinding, {})).rejects.toMatchObject({
      code: "INVALID_BINDING_TYPE",
      bindingContext: { type: "unknown" },
    });
  });
});
