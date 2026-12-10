/**
 * Tests for JsonTenantRepository — in-memory JSON tenant store.
 *
 * Verifies CRUD operations, immutability, identifier validation,
 * duplicate rejection, deep-merge updates, and stable list ordering.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { JsonTenantRepository } from "../../src/lifecycle/json-tenant-repository.js";
import { TenantLifecycleError } from "../../src/lifecycle/tenant-lifecycle-error.js";
import type { TenantConfiguration } from "../../src/schema/index.js";

function makeConfig(overrides?: Partial<TenantConfiguration>): TenantConfiguration {
  return {
    tenantId: "test-tenant",
    name: "Test Tenant",
    features: { darkMode: true },
    pages: [
      {
        id: "home",
        title: "Home",
        route: "/",
        sections: [{ id: "hero", type: "HeroCarousel" }],
      },
    ],
    layouts: [],
    metadata: {
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    ...overrides,
  };
}

describe("JsonTenantRepository", () => {
  let repo: JsonTenantRepository;

  beforeEach(() => {
    repo = new JsonTenantRepository();
  });

  // -------------------------------------------------------------------------
  // CREATE
  // -------------------------------------------------------------------------
  describe("create", () => {
    it("stores and returns a new tenant configuration", () => {
      const config = makeConfig();
      const result = repo.create(config);

      expect(result.tenantId).toBe("test-tenant");
      expect(result.name).toBe("Test Tenant");
      expect(result.features).toEqual({ darkMode: true });
    });

    it("returns a deep copy (not the original object)", () => {
      const config = makeConfig();
      const result = repo.create(config);

      // Mutating the result should not affect the stored config
      (result as Record<string, unknown>).name = "Mutated";
      const stored = repo.read("test-tenant");
      expect(stored?.name).toBe("Test Tenant");
    });

    it("does not mutate the caller-owned input", () => {
      const config = makeConfig();
      const originalName = config.name;
      repo.create(config);

      expect(config.name).toBe(originalName);
    });

    it("throws DUPLICATE_TENANT for an existing tenantId", () => {
      const config = makeConfig();
      repo.create(config);

      expect(() => repo.create(config)).toThrow(TenantLifecycleError);
      try {
        repo.create(config);
      } catch (e) {
        const err = e as TenantLifecycleError;
        expect(err.code).toBe("DUPLICATE_TENANT");
        expect(err.operation).toBe("create");
        expect(err.tenantId).toBe("test-tenant");
      }
    });

    it("throws INVALID_IDENTIFIER for an invalid tenantId", () => {
      const config = makeConfig({ tenantId: "INVALID_ID" as unknown as string });

      expect(() => repo.create(config)).toThrow(TenantLifecycleError);
      try {
        repo.create(config);
      } catch (e) {
        const err = e as TenantLifecycleError;
        expect(err.code).toBe("INVALID_IDENTIFIER");
        expect(err.operation).toBe("create");
        expect(err.tenantId).toBe("INVALID_ID");
      }
    });

    it("throws INVALID_IDENTIFIER for tenantId too short", () => {
      const config = makeConfig({ tenantId: "ab" as unknown as string });

      expect(() => repo.create(config)).toThrow(TenantLifecycleError);
      try {
        repo.create(config);
      } catch (e) {
        const err = e as TenantLifecycleError;
        expect(err.code).toBe("INVALID_IDENTIFIER");
      }
    });

    it("does not write when identifier is invalid (existing state unchanged)", () => {
      const validConfig = makeConfig();
      repo.create(validConfig);

      // Try to create with invalid id
      const badConfig = makeConfig({ tenantId: "BAD!" as unknown as string });
      try {
        repo.create(badConfig);
      } catch {
        // expected
      }

      // Only the valid tenant exists
      expect(repo.list()).toHaveLength(1);
      expect(repo.list()[0].tenantId).toBe("test-tenant");
    });
  });

  // -------------------------------------------------------------------------
  // READ
  // -------------------------------------------------------------------------
  describe("read", () => {
    it("returns the stored configuration", () => {
      repo.create(makeConfig());
      const result = repo.read("test-tenant");

      expect(result).not.toBeNull();
      expect(result!.tenantId).toBe("test-tenant");
    });

    it("returns null for a non-existent tenantId", () => {
      const result = repo.read("non-existent");
      expect(result).toBeNull();
    });

    it("returns a deep copy (not the stored reference)", () => {
      repo.create(makeConfig());
      const result1 = repo.read("test-tenant");
      const result2 = repo.read("test-tenant");

      // Should be equal but not the same reference
      expect(result1).toEqual(result2);
      expect(result1).not.toBe(result2);
    });
  });

  // -------------------------------------------------------------------------
  // LIST
  // -------------------------------------------------------------------------
  describe("list", () => {
    it("returns empty array for empty repository", () => {
      expect(repo.list()).toEqual([]);
    });

    it("returns metadata for all stored tenants", () => {
      repo.create(makeConfig({ tenantId: "alpha-site" }));
      repo.create(makeConfig({ tenantId: "beta-site", name: "Beta" }));

      const list = repo.list();
      expect(list).toHaveLength(2);
      expect(list[0].tenantId).toBe("alpha-site");
      expect(list[1].tenantId).toBe("beta-site");
    });

    it("returns metadata fields correctly", () => {
      repo.create(
        makeConfig({
          tenantId: "my-site",
          name: "My Site",
          metadata: {
            version: "2.0.0",
            createdAt: "2026-06-01T00:00:00.000Z",
            updatedAt: "2026-06-15T00:00:00.000Z",
          },
        }),
      );

      const list = repo.list();
      expect(list[0]).toEqual({
        tenantId: "my-site",
        name: "My Site",
        version: "2.0.0",
        createdAt: "2026-06-01T00:00:00.000Z",
        updatedAt: "2026-06-15T00:00:00.000Z",
      });
    });

    it("returns stable insertion order", () => {
      repo.create(makeConfig({ tenantId: "charlie-site" }));
      repo.create(makeConfig({ tenantId: "alpha-site" }));
      repo.create(makeConfig({ tenantId: "beta-site" }));

      const ids = repo.list().map((m) => m.tenantId);
      expect(ids).toEqual(["charlie-site", "alpha-site", "beta-site"]);
    });
  });

  // -------------------------------------------------------------------------
  // UPDATE
  // -------------------------------------------------------------------------
  describe("update", () => {
    it("deep-merges partial update into existing configuration", () => {
      repo.create(makeConfig());
      const result = repo.update("test-tenant", { name: "Updated Name" });

      expect(result.name).toBe("Updated Name");
      expect(result.tenantId).toBe("test-tenant");
      // Unmodified fields remain
      expect(result.features).toEqual({ darkMode: true });
    });

    it("deep-merges nested objects", () => {
      repo.create(makeConfig({ features: { darkMode: true, analytics: false } }));
      const result = repo.update("test-tenant", {
        features: { analytics: true },
      } as Partial<TenantConfiguration>);

      // Both keys exist; analytics is updated, darkMode remains
      expect(result.features).toEqual({ darkMode: true, analytics: true });
    });

    it("does not mutate the caller-owned partial", () => {
      repo.create(makeConfig());
      const partial = { name: "New Name" };
      const originalPartial = { ...partial };
      repo.update("test-tenant", partial);

      expect(partial).toEqual(originalPartial);
    });

    it("returns a deep copy (mutating result does not affect store)", () => {
      repo.create(makeConfig());
      const result = repo.update("test-tenant", { name: "Updated" });
      (result as Record<string, unknown>).name = "Mutated";

      const stored = repo.read("test-tenant");
      expect(stored!.name).toBe("Updated");
    });

    it("throws TENANT_NOT_FOUND for non-existent tenantId", () => {
      expect(() => repo.update("ghost", { name: "X" })).toThrow(TenantLifecycleError);
      try {
        repo.update("ghost", { name: "X" });
      } catch (e) {
        const err = e as TenantLifecycleError;
        expect(err.code).toBe("TENANT_NOT_FOUND");
        expect(err.operation).toBe("update");
        expect(err.tenantId).toBe("ghost");
      }
    });

    it("throws INVALID_IDENTIFIER if tenantId in partial is invalid", () => {
      repo.create(makeConfig());
      expect(() =>
        repo.update("test-tenant", { tenantId: "BAD!" as unknown as string }),
      ).toThrow(TenantLifecycleError);
      try {
        repo.update("test-tenant", { tenantId: "BAD!" as unknown as string });
      } catch (e) {
        const err = e as TenantLifecycleError;
        expect(err.code).toBe("INVALID_IDENTIFIER");
        expect(err.operation).toBe("update");
      }
    });

    it("rejects changing tenantId to a different valid identifier", () => {
      repo.create(makeConfig());
      expect(() =>
        repo.update("test-tenant", { tenantId: "different-tenant" }),
      ).toThrow(TenantLifecycleError);
      try {
        repo.update("test-tenant", { tenantId: "different-tenant" });
      } catch (e) {
        const err = e as TenantLifecycleError;
        expect(err.code).toBe("INVALID_IDENTIFIER");
        expect(err.operation).toBe("update");
        expect(err.message).toContain("Cannot change tenant identifier");
      }
      // Stored state unchanged
      const stored = repo.read("test-tenant");
      expect(stored!.tenantId).toBe("test-tenant");
    });

    it("leaves stored state unchanged on validation failure", () => {
      repo.create(makeConfig());
      try {
        repo.update("test-tenant", { tenantId: "INVALID" as unknown as string });
      } catch {
        // expected
      }
      const stored = repo.read("test-tenant");
      expect(stored!.tenantId).toBe("test-tenant");
    });

    it("replaces arrays in deep merge (does not concatenate)", () => {
      repo.create(makeConfig());
      const newPages = [
        {
          id: "new-page",
          title: "New",
          route: "/new",
          sections: [],
        },
      ];
      const result = repo.update("test-tenant", { pages: newPages } as Partial<TenantConfiguration>);
      expect(result.pages).toHaveLength(1);
      expect(result.pages[0].id).toBe("new-page");
    });
  });

  // -------------------------------------------------------------------------
  // DELETE
  // -------------------------------------------------------------------------
  describe("delete", () => {
    it("removes a stored tenant", () => {
      repo.create(makeConfig());
      repo.delete("test-tenant");
      expect(repo.read("test-tenant")).toBeNull();
      expect(repo.list()).toHaveLength(0);
    });

    it("throws TENANT_NOT_FOUND for non-existent tenantId", () => {
      expect(() => repo.delete("ghost")).toThrow(TenantLifecycleError);
      try {
        repo.delete("ghost");
      } catch (e) {
        const err = e as TenantLifecycleError;
        expect(err.code).toBe("TENANT_NOT_FOUND");
        expect(err.operation).toBe("delete");
        expect(err.tenantId).toBe("ghost");
      }
    });
  });

  // -------------------------------------------------------------------------
  // INITIAL STATE
  // -------------------------------------------------------------------------
  describe("initial state constructor", () => {
    it("accepts initial entries", () => {
      const config = makeConfig();
      const repo2 = new JsonTenantRepository([config]);

      expect(repo2.read("test-tenant")).not.toBeNull();
      expect(repo2.list()).toHaveLength(1);
    });

    it("does not mutate initial entries", () => {
      const config = makeConfig();
      const originalName = config.name;
      new JsonTenantRepository([config]);

      expect(config.name).toBe(originalName);
    });

    it("rejects invalid identifiers in initial entries", () => {
      const config = makeConfig({ tenantId: "INVALID_ID" as unknown as string });
      expect(() => new JsonTenantRepository([config])).toThrow(TenantLifecycleError);
      try {
        new JsonTenantRepository([config]);
      } catch (e) {
        expect(e).toBeInstanceOf(TenantLifecycleError);
        expect((e as TenantLifecycleError).code).toBe("INVALID_IDENTIFIER");
      }
    });

    it("rejects duplicate identifiers in initial entries", () => {
      const config = makeConfig();
      expect(() => new JsonTenantRepository([config, config])).toThrow(TenantLifecycleError);
      try {
        new JsonTenantRepository([config, config]);
      } catch (e) {
        expect(e).toBeInstanceOf(TenantLifecycleError);
        expect((e as TenantLifecycleError).code).toBe("DUPLICATE_TENANT");
      }
    });
  });

  // -------------------------------------------------------------------------
  // IDENTIFIER VALIDATION ON ALL OPERATIONS (regression)
  // -------------------------------------------------------------------------
  describe("identifier validation on read/update/delete", () => {
    it("read throws INVALID_IDENTIFIER for invalid tenantId", () => {
      const config = makeConfig();
      repo.create(config);

      expect(() => repo.read("BAD ID!")).toThrow(TenantLifecycleError);
      try {
        repo.read("BAD ID!");
      } catch (e) {
        expect((e as TenantLifecycleError).code).toBe("INVALID_IDENTIFIER");
        expect((e as TenantLifecycleError).operation).toBe("read");
      }
    });

    it("update throws INVALID_IDENTIFIER for invalid tenantId before checking existence", () => {
      expect(() => repo.update("BAD ID!", { name: "X" })).toThrow(TenantLifecycleError);
      try {
        repo.update("BAD ID!", { name: "X" });
      } catch (e) {
        expect((e as TenantLifecycleError).code).toBe("INVALID_IDENTIFIER");
        expect((e as TenantLifecycleError).operation).toBe("update");
      }
    });

    it("delete throws INVALID_IDENTIFIER for invalid tenantId before checking existence", () => {
      expect(() => repo.delete("BAD ID!")).toThrow(TenantLifecycleError);
      try {
        repo.delete("BAD ID!");
      } catch (e) {
        expect((e as TenantLifecycleError).code).toBe("INVALID_IDENTIFIER");
        expect((e as TenantLifecycleError).operation).toBe("delete");
      }
    });

    it("read with invalid id does not modify stored state", () => {
      const config = makeConfig();
      repo.create(config);

      expect(() => repo.read("NOT VALID")).toThrow(TenantLifecycleError);
      expect(repo.read("test-tenant")).not.toBeNull();
      expect(repo.list()).toHaveLength(1);
    });
  });
});
