/**
 * Tests for the canonical tenant identifier schema.
 *
 * Verifies strict lowercase grammar, path-specific Zod issues, and edge cases.
 */
import { describe, expect, it } from "vitest";
import { TenantIdSchema } from "../../src/schema/tenant-id.js";

describe("TenantIdSchema", () => {
  describe("valid identifiers", () => {
    const validIds = [
      "abc",
      "my-site",
      "tenant-001",
      "a1b",
      "site-with-multiple-parts",
      "aaa",
      "a".repeat(63),
      "site123",
      "my-site-v2",
      "a-b-c",
      "ab-c",
      "a-bc",
    ];

    it.each(validIds)("accepts %s", (id) => {
      const result = TenantIdSchema.safeParse(id);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toBe(id);
      }
    });
  });

  describe("invalid identifiers — too short", () => {
    it("rejects empty string", () => {
      const result = TenantIdSchema.safeParse("");
      expect(result.success).toBe(false);
    });

    it("rejects single character", () => {
      const result = TenantIdSchema.safeParse("a");
      expect(result.success).toBe(false);
    });

    it("rejects two characters", () => {
      const result = TenantIdSchema.safeParse("ab");
      expect(result.success).toBe(false);
    });
  });

  describe("invalid identifiers — too long", () => {
    it("rejects identifier longer than 63 characters", () => {
      const result = TenantIdSchema.safeParse("a".repeat(64));
      expect(result.success).toBe(false);
    });
  });

  describe("invalid identifiers — grammar violations", () => {
    const invalidIds = [
      { id: "123-site", reason: "starts with digit" },
      { id: "-site", reason: "starts with hyphen" },
      { id: "site-", reason: "ends with hyphen" },
      { id: "site--name", reason: "consecutive hyphens" },
      { id: "My-Site", reason: "contains uppercase" },
      { id: "my_site", reason: "contains underscore" },
      { id: "my site", reason: "contains space" },
      { id: "my.site", reason: "contains dot" },
      { id: "site@name", reason: "contains special character" },
      { id: "ALLCAPS", reason: "all uppercase" },
    ];

    it.each(invalidIds)("rejects $id ($reason)", ({ id }) => {
      const result = TenantIdSchema.safeParse(id);
      expect(result.success).toBe(false);
    });
  });

  describe("error reporting", () => {
    it("provides path-specific issues for non-string input", () => {
      const result = TenantIdSchema.safeParse(123);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.length).toBeGreaterThan(0);
        expect(result.error.issues[0].path).toEqual([]);
      }
    });

    it("provides descriptive message for invalid pattern", () => {
      const result = TenantIdSchema.safeParse("Invalid-Id");
      expect(result.success).toBe(false);
      if (!result.success) {
        const messages = result.error.issues.map((i) => i.message);
        expect(messages.some((m) => m.includes("lowercase"))).toBe(true);
      }
    });

    it("provides descriptive message for too short", () => {
      const result = TenantIdSchema.safeParse("ab");
      expect(result.success).toBe(false);
      if (!result.success) {
        const messages = result.error.issues.map((i) => i.message);
        expect(messages.some((m) => m.includes("at least 3"))).toBe(true);
      }
    });
  });
});
