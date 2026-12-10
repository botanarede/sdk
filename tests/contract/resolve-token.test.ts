/**
 * Tests for resolveToken — direct-path dot-notation token lookup.
 */
import { describe, it, expect } from "vitest";
import { resolveToken } from "../../src/resolution/resolve-token.js";

describe("resolveToken", () => {
  describe("successful lookups", () => {
    it("resolves a top-level property", () => {
      const result = resolveToken("name", { name: "My Site" });
      expect(result).toEqual({ found: true, value: "My Site" });
    });

    it("resolves a nested property", () => {
      const ctx = { config: { name: "Test", version: "1.0" } };
      const result = resolveToken("config.name", ctx);
      expect(result).toEqual({ found: true, value: "Test" });
    });

    it("resolves deeply nested properties", () => {
      const ctx = { a: { b: { c: { d: 42 } } } };
      const result = resolveToken("a.b.c.d", ctx);
      expect(result).toEqual({ found: true, value: 42 });
    });

    it("resolves null values as found", () => {
      const ctx = { key: null };
      const result = resolveToken("key", ctx);
      expect(result).toEqual({ found: true, value: null });
    });

    it("resolves boolean false as found", () => {
      const ctx = { enabled: false };
      const result = resolveToken("enabled", ctx);
      expect(result).toEqual({ found: true, value: false });
    });

    it("resolves zero as found", () => {
      const ctx = { count: 0 };
      const result = resolveToken("count", ctx);
      expect(result).toEqual({ found: true, value: 0 });
    });

    it("resolves empty string as found", () => {
      const ctx = { text: "" };
      const result = resolveToken("text", ctx);
      expect(result).toEqual({ found: true, value: "" });
    });

    it("resolves array values", () => {
      const ctx = { items: [1, 2, 3] };
      const result = resolveToken("items", ctx);
      expect(result).toEqual({ found: true, value: [1, 2, 3] });
    });

    it("resolves undefined value as found when property exists", () => {
      const ctx = { key: undefined };
      const result = resolveToken("key", ctx);
      expect(result).toEqual({ found: true, value: undefined });
    });
  });

  describe("failed lookups", () => {
    it("returns diagnostic for empty path", () => {
      const result = resolveToken("", { name: "test" });
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.path).toBe("");
      }
    });

    it("returns diagnostic for missing top-level property", () => {
      const result = resolveToken("missing", { name: "test" });
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.path).toBe("missing");
        expect(result.diagnostic.message).toContain("missing");
      }
    });

    it("returns diagnostic for missing nested property", () => {
      const ctx = { config: { name: "test" } };
      const result = resolveToken("config.version", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.path).toBe("config.version");
      }
    });

    it("returns diagnostic when traversing through null", () => {
      const ctx = { parent: null };
      const result = resolveToken("parent.child", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.message).toContain("null");
      }
    });

    it("returns diagnostic when traversing through undefined", () => {
      const ctx = { parent: undefined };
      const result = resolveToken("parent.child", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.message).toContain("undefined");
      }
    });

    it("returns diagnostic when traversing through a primitive", () => {
      const ctx = { count: 42 };
      const result = resolveToken("count.value", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.message).toContain("not an object");
      }
    });

    it("returns diagnostic when traversing through a string", () => {
      const ctx = { name: "hello" };
      const result = resolveToken("name.length", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
      }
    });
  });

  describe("prototype pollution prevention", () => {
    it("returns not-found for toString", () => {
      const ctx = { name: "test" };
      const result = resolveToken("toString", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
      }
    });

    it("returns not-found for constructor", () => {
      const ctx = { name: "test" };
      const result = resolveToken("constructor", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
      }
    });

    it("returns not-found for __proto__", () => {
      const ctx = { name: "test" };
      const result = resolveToken("__proto__", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
      }
    });
  });

  describe("empty segment validation", () => {
    it("returns not-found for consecutive dots (a..b)", () => {
      const ctx = { a: { b: 1 } };
      const result = resolveToken("a..b", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.message).toContain("empty segments");
      }
    });

    it("returns not-found for leading dot (.a)", () => {
      const ctx = { a: 1 };
      const result = resolveToken(".a", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.message).toContain("empty segments");
      }
    });

    it("returns not-found for trailing dot (a.)", () => {
      const ctx = { a: 1 };
      const result = resolveToken("a.", ctx);
      expect(result.found).toBe(false);
      if (!result.found) {
        expect(result.diagnostic.code).toBe("TOKEN_NOT_FOUND");
        expect(result.diagnostic.message).toContain("empty segments");
      }
    });
  });

  describe("does not mutate context", () => {
    it("context remains unchanged after resolution", () => {
      const ctx = { a: { b: { c: 1 } } };
      const frozen = JSON.parse(JSON.stringify(ctx));
      resolveToken("a.b.c", ctx);
      expect(ctx).toEqual(frozen);
    });
  });
});
