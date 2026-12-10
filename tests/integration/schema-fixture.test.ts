/**
 * Integration test: validate the sample-tenant fixture against the canonical schema.
 *
 * Ensures the fixture remains schema-compliant as the schema evolves.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TenantConfigurationSchema } from "../../src/core/index.js";

const FIXTURES_DIR = resolve(__dirname, "../fixtures");

function loadFixture(name: string): unknown {
  return JSON.parse(readFileSync(resolve(FIXTURES_DIR, name), "utf8"));
}

describe("sample-tenant.json fixture against TenantConfigurationSchema", () => {
  it("parses successfully", () => {
    const fixture = loadFixture("sample-tenant.json");
    const result = TenantConfigurationSchema.safeParse(fixture);
    expect(result.success).toBe(true);
  });

  it("produces a typed TenantConfiguration with expected fields", () => {
    const fixture = loadFixture("sample-tenant.json");
    const result = TenantConfigurationSchema.safeParse(fixture);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.tenantId).toBe("test-tenant-001");
      expect(result.data.name).toBe("Test Tenant");
      expect(result.data.features.darkMode).toBe(true);
      expect(result.data.pages).toHaveLength(3);
      expect(result.data.layouts).toHaveLength(1);
      expect(result.data.metadata.version).toBe("1.0.0");
    }
  });

  it("does not mutate the loaded fixture", () => {
    const fixture = loadFixture("sample-tenant.json");
    const snapshot = JSON.stringify(fixture);
    TenantConfigurationSchema.safeParse(fixture);
    expect(JSON.stringify(fixture)).toBe(snapshot);
  });
});
