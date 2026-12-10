/**
 * Tests for Database and Content Port interfaces.
 * Verifies that Port types are exported from the contracts entry and that mock implementations
 * satisfy the typed contracts.
 */
import { describe, it, expect } from "vitest";
import type {
  DatabasePort,
  DocumentResult,
  CollectionResult,
  CollectionQuery,
  QueryFilter,
  QueryOperator,
  ContentPort,
  ContentResult,
} from "../../src/contracts/index.js";

describe("DatabasePort interface", () => {
  it("accepts a conforming implementation with all operations", async () => {
    const mockDb: DatabasePort = {
      async getDocument(path: string): Promise<DocumentResult> {
        return { id: "1", name: "test", _path: path };
      },
      async queryCollection(
        path: string,
        query?: CollectionQuery,
      ): Promise<CollectionResult> {
        void path;
        void query;
        return [{ id: "1" }, { id: "2" }];
      },
      async writeDocument(
        path: string,
        data: Record<string, unknown>,
      ): Promise<void> {
        void path;
        void data;
      },
      async deleteDocument(path: string): Promise<void> {
        void path;
      },
    };

    const doc = await mockDb.getDocument("tenants/abc/menus/lunch");
    expect(doc).toEqual({ id: "1", name: "test", _path: "tenants/abc/menus/lunch" });

    const coll = await mockDb.queryCollection("tenants/abc/events");
    expect(coll).toHaveLength(2);

    await expect(
      mockDb.writeDocument("tenants/abc/data/x", { value: 42 }),
    ).resolves.toBeUndefined();
  });

  it("returns null for missing documents (contractual absence)", async () => {
    const mockDb: DatabasePort = {
      async getDocument(): Promise<DocumentResult> {
        return null;
      },
      async queryCollection(): Promise<CollectionResult> {
        return [];
      },
      async writeDocument(): Promise<void> {},
      async deleteDocument(): Promise<void> {},
    };

    const result = await mockDb.getDocument("missing/path");
    expect(result).toBeNull();
  });

  it("passes query parameters correctly", async () => {
    let capturedQuery: CollectionQuery | undefined;
    const mockDb: DatabasePort = {
      async getDocument(): Promise<DocumentResult> {
        return null;
      },
      async queryCollection(
        _path: string,
        query?: CollectionQuery,
      ): Promise<CollectionResult> {
        capturedQuery = query;
        return [];
      },
      async writeDocument(): Promise<void> {},
      async deleteDocument(): Promise<void> {},
    };

    const query: CollectionQuery = {
      limit: 10,
      orderBy: "createdAt",
      orderDirection: "desc",
      where: [{ field: "status", op: "==", value: "active" }],
    };

    await mockDb.queryCollection("test/collection", query);
    expect(capturedQuery).toEqual(query);
  });

  it("QueryFilter and QueryOperator types are usable", () => {
    const filter: QueryFilter = { field: "age", op: ">=", value: 18 };
    expect(filter.op).toBe(">=");

    const ops: QueryOperator[] = [
      "==", "!=", "<", "<=", ">", ">=", "in", "not-in", "array-contains",
    ];
    expect(ops).toHaveLength(9);
  });
});

describe("ContentPort interface", () => {
  it("accepts a conforming implementation", async () => {
    const mockContent: ContentPort = {
      async loadContent(path: string): Promise<ContentResult | null> {
        if (path === "pages/about") {
          return { content: "<h1>About</h1>", metadata: { title: "About" } };
        }
        return null;
      },
    };

    const result = await mockContent.loadContent("pages/about");
    expect(result).toEqual({
      content: "<h1>About</h1>",
      metadata: { title: "About" },
    });
  });

  it("returns null for missing content (contractual absence)", async () => {
    const mockContent: ContentPort = {
      async loadContent(): Promise<ContentResult | null> {
        return null;
      },
    };

    const result = await mockContent.loadContent("missing/content");
    expect(result).toBeNull();
  });

  it("content result without metadata is valid", async () => {
    const mockContent: ContentPort = {
      async loadContent(): Promise<ContentResult | null> {
        return { content: "plain text" };
      },
    };

    const result = await mockContent.loadContent("any");
    expect(result).toEqual({ content: "plain text" });
    expect(result?.metadata).toBeUndefined();
  });
});
