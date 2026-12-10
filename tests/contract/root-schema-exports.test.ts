/**
 * Tests verifying that the root entry point exports canonical tenant schemas.
 */
import { describe, expect, it } from "vitest";

describe("root entry schema exports", () => {
  it("exports TenantIdSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.TenantIdSchema).toBeDefined();
    expect(root.TenantIdSchema.safeParse("valid-id").success).toBe(true);
  });

  it("exports TenantConfigurationSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.TenantConfigurationSchema).toBeDefined();
  });

  it("exports FeatureFlagsSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.FeatureFlagsSchema).toBeDefined();
  });

  it("exports PageSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.PageSchema).toBeDefined();
  });

  it("exports SectionSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.SectionSchema).toBeDefined();
  });

  it("exports LayoutSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.LayoutSchema).toBeDefined();
  });

  it("exports LayoutSlotSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.LayoutSlotSchema).toBeDefined();
  });

  it("exports DataBindingSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.DataBindingSchema).toBeDefined();
  });

  it("exports OperationalMetadataSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.OperationalMetadataSchema).toBeDefined();
  });

  it("all schema exports are Zod schemas with safeParse", async () => {
    const root = await import("../../src/core/index.js");
    const schemas = [
      root.TenantIdSchema,
      root.TenantConfigurationSchema,
      root.FeatureFlagsSchema,
      root.PageSchema,
      root.SectionSchema,
      root.LayoutSchema,
      root.LayoutSlotSchema,
      root.DataBindingSchema,
      root.OperationalMetadataSchema,
    ];
    for (const schema of schemas) {
      expect(typeof schema.safeParse).toBe("function");
    }
  });
});
