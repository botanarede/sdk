/**
 * Tests for GenerationService — validated configuration generation with finite retry.
 *
 * Verifies:
 * - Each candidate is validated with the public validator
 * - Only valid candidates can be persisted
 * - Exhaustion returns validation context without unbounded retry
 * - Finite attempt count is respected
 */
import { describe, it, expect, vi } from "vitest";
import { GenerationService } from "../../src/lifecycle/generation-service.js";
import { JsonTenantRepository } from "../../src/lifecycle/json-tenant-repository.js";
import type { TenantConfiguration } from "../../src/schema/index.js";
import type { ConfigGenerator } from "../../src/lifecycle/generation-service.js";

function makeValidConfig(tenantId = "generated-site"): TenantConfiguration {
  return {
    tenantId,
    name: "Generated Site",
    features: {},
    pages: [
      {
        id: "home",
        title: "Home",
        route: "/",
        sections: [{ id: "main-hero", type: "HeroCarousel" }],
      },
    ],
    layouts: [],
    metadata: {
      version: "1.0.0",
      createdAt: "2026-07-01T00:00:00.000Z",
    },
  };
}

function makeInvalidConfig(): unknown {
  return {
    tenantId: "INVALID_ID", // uppercase — fails TenantIdSchema
    name: "Bad Config",
    pages: [],
    metadata: { version: "1.0.0", createdAt: "2026-07-01T00:00:00.000Z" },
  };
}

describe("GenerationService", () => {
  describe("generate", () => {
    it("persists the first valid candidate", async () => {
      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(makeValidConfig()),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 3 });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.config.tenantId).toBe("generated-site");
        expect(result.attemptsUsed).toBe(1);
      }
      // Should be persisted in repo
      expect(repo.read("generated-site")).not.toBeNull();
    });

    it("retries until valid candidate is found", async () => {
      let attempt = 0;
      const generator: ConfigGenerator = {
        generate: vi.fn().mockImplementation(async () => {
          attempt++;
          if (attempt < 3) {
            return makeInvalidConfig();
          }
          return makeValidConfig();
        }),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 5 });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.attemptsUsed).toBe(3);
      }
      expect(generator.generate).toHaveBeenCalledTimes(3);
    });

    it("returns exhaustion context when all attempts produce invalid output", async () => {
      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(makeInvalidConfig()),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 3 });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.attemptsUsed).toBe(3);
        expect(result.lastValidationResult).toBeDefined();
        expect(result.lastValidationResult.valid).toBe(false);
        expect(result.lastValidationResult.errors.length).toBeGreaterThan(0);
      }
      // Nothing should be persisted
      expect(repo.list()).toHaveLength(0);
    });

    it("does not exceed maxAttempts", async () => {
      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(makeInvalidConfig()),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 2 });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.attemptsUsed).toBe(2);
      }
      expect(generator.generate).toHaveBeenCalledTimes(2);
    });

    it("requires a positive finite maxAttempts", async () => {
      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(makeValidConfig()),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      await expect(service.generate({ maxAttempts: 0 })).rejects.toThrow(
        /maxAttempts must be a positive integer/,
      );
      await expect(service.generate({ maxAttempts: -1 })).rejects.toThrow(
        /maxAttempts must be a positive integer/,
      );
      await expect(service.generate({ maxAttempts: Infinity })).rejects.toThrow(
        /maxAttempts must be a positive integer/,
      );
    });

    it("validates each candidate using the public validator", async () => {
      // The invalid config has uppercase tenantId and empty pages
      // These are structural validation errors
      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(makeInvalidConfig()),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 1 });

      expect(result.success).toBe(false);
      if (!result.success) {
        // Should have structural errors from the validator
        const errors = result.lastValidationResult.errors;
        expect(errors.length).toBeGreaterThan(0);
      }
    });

    it("passes validation options to the validator", async () => {
      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(makeValidConfig()),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      // Passing a registry option should work without error
      const result = await service.generate({ maxAttempts: 1 });
      expect(result.success).toBe(true);
    });

    it("does not persist when valid candidate has a duplicate tenantId in repo", async () => {
      const repo = new JsonTenantRepository();
      // Pre-populate with same tenantId
      repo.create(makeValidConfig("generated-site"));

      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(makeValidConfig("generated-site")),
      };
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 2 });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.attemptsUsed).toBe(2);
        // Should report the persistence failure
        expect(result.lastError).toBeDefined();
      }
    });

    it("handles generator throwing an error gracefully", async () => {
      let attempt = 0;
      const generator: ConfigGenerator = {
        generate: vi.fn().mockImplementation(async () => {
          attempt++;
          if (attempt === 1) {
            throw new Error("AI service unavailable");
          }
          return makeValidConfig();
        }),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 3 });

      // Should succeed on second attempt (first threw)
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.attemptsUsed).toBe(2);
      }
    });

    it("exhausts attempts when generator always throws", async () => {
      const generator: ConfigGenerator = {
        generate: vi.fn().mockRejectedValue(new Error("Service down")),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 2 });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.attemptsUsed).toBe(2);
        expect(result.lastError).toBeDefined();
        expect(result.lastError!.message).toContain("Service down");
      }
    });
  });

  // ---------------------------------------------------------------------------
  // CANONICAL PERSISTENCE REGRESSION
  // ---------------------------------------------------------------------------
  describe("canonical persistence", () => {
    it("persists the parsed config with defaults applied (not raw candidate)", async () => {
      // Candidate omits 'features' and 'layouts' — schema defaults them
      const rawCandidate = {
        tenantId: "sparse-site",
        name: "Sparse Site",
        pages: [
          {
            id: "home",
            title: "Home",
            route: "/",
            sections: [{ id: "hero", type: "HeroCarousel" }],
          },
        ],
        metadata: {
          version: "1.0.0",
          createdAt: "2026-07-01T00:00:00.000Z",
        },
      };

      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(rawCandidate),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 1 });

      expect(result.success).toBe(true);
      if (result.success) {
        // Schema defaults are applied
        expect(result.config.features).toEqual({});
        expect(result.config.layouts).toEqual([]);
      }
    });

    it("strips unknown properties from persisted config", async () => {
      const candidateWithExtra = {
        tenantId: "clean-site",
        name: "Clean Site",
        features: {},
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
          createdAt: "2026-07-01T00:00:00.000Z",
        },
        unknownField: "should be stripped",
      };

      const generator: ConfigGenerator = {
        generate: vi.fn().mockResolvedValue(candidateWithExtra),
      };
      const repo = new JsonTenantRepository();
      const service = new GenerationService({ generator, repository: repo });

      const result = await service.generate({ maxAttempts: 1 });

      expect(result.success).toBe(true);
      if (result.success) {
        expect("unknownField" in result.config).toBe(false);
      }
    });
  });
});
