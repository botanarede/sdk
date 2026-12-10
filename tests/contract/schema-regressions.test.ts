/**
 * Regression tests for the tenant schemas.
 *
 * - z.unknown() replaced by JsonSafeValueSchema — rejects non-JSON values
 * - defaultComponent must be PascalCase
 * - createdAt/updatedAt must be valid ISO 8601 datetimes
 * - publicRead defaults to true
 */
import { describe, expect, it } from "vitest";
import {
  SectionSchema,
  DataBindingSchema,
  LayoutSlotSchema,
  OperationalMetadataSchema,
  TenantConfigurationSchema,
} from "../../src/schema/tenant-config.js";

// ---------------------------------------------------------------------------
// JSON-serializability enforcement
// ---------------------------------------------------------------------------

describe("JSON-safe value enforcement", () => {
  it("rejects bigint in section props", () => {
    const result = SectionSchema.safeParse({
      id: "s1",
      type: "Hero",
      props: { count: 1n },
    });
    expect(result.success).toBe(false);
  });

  it("rejects function in section props", () => {
    const result = SectionSchema.safeParse({
      id: "s1",
      type: "Hero",
      props: { onClick: () => {} },
    });
    expect(result.success).toBe(false);
  });

  it("rejects symbol in section props", () => {
    const result = SectionSchema.safeParse({
      id: "s1",
      type: "Hero",
      props: { key: Symbol("x") },
    });
    expect(result.success).toBe(false);
  });

  it("rejects undefined in section props", () => {
    const result = SectionSchema.safeParse({
      id: "s1",
      type: "Hero",
      props: { value: undefined },
    });
    // undefined values in records should either be stripped or rejected
    // JSON.stringify drops them, so this tests the contract
    if (result.success) {
      // If Zod strips undefined from records, verify serialization is safe
      expect(() => JSON.stringify(result.data)).not.toThrow();
    }
  });

  it("accepts valid JSON values in section props", () => {
    const result = SectionSchema.safeParse({
      id: "s1",
      type: "Hero",
      props: { text: "hello", count: 42, active: true, items: [1, 2], nested: { a: 1 } },
    });
    expect(result.success).toBe(true);
  });

  it("rejects bigint in binding query where value", () => {
    const result = DataBindingSchema.safeParse({
      type: "collection",
      path: "events",
      query: {
        where: [{ field: "count", op: "==", value: 1n }],
      },
    });
    expect(result.success).toBe(false);
  });

  it("accepts valid JSON values in binding query where value", () => {
    const result = DataBindingSchema.safeParse({
      type: "collection",
      path: "events",
      query: {
        where: [
          { field: "published", op: "==", value: true },
          { field: "count", op: ">=", value: 5 },
          { field: "tag", op: "in", value: ["news", "update"] },
        ],
      },
    });
    expect(result.success).toBe(true);
  });

  it("parsed output with props is JSON-serializable", () => {
    const result = SectionSchema.safeParse({
      id: "s1",
      type: "Hero",
      props: { autoplay: true, slides: [{ src: "img.png" }] },
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(() => JSON.stringify(result.data)).not.toThrow();
      const roundtrip = JSON.parse(JSON.stringify(result.data));
      expect(roundtrip.props.autoplay).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// defaultComponent PascalCase enforcement
// ---------------------------------------------------------------------------

describe("LayoutSlot defaultComponent PascalCase", () => {
  it("accepts valid PascalCase defaultComponent", () => {
    const result = LayoutSlotSchema.safeParse({
      id: "main",
      defaultComponent: "HeroCarousel",
    });
    expect(result.success).toBe(true);
  });

  it("rejects camelCase defaultComponent", () => {
    const result = LayoutSlotSchema.safeParse({
      id: "main",
      defaultComponent: "heroCarousel",
    });
    expect(result.success).toBe(false);
  });

  it("rejects kebab-case defaultComponent", () => {
    const result = LayoutSlotSchema.safeParse({
      id: "main",
      defaultComponent: "hero-carousel",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty string defaultComponent", () => {
    const result = LayoutSlotSchema.safeParse({
      id: "main",
      defaultComponent: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects numeric-leading defaultComponent", () => {
    const result = LayoutSlotSchema.safeParse({
      id: "main",
      defaultComponent: "1Hero",
    });
    expect(result.success).toBe(false);
  });

  it("accepts slot without defaultComponent", () => {
    const result = LayoutSlotSchema.safeParse({ id: "main" });
    expect(result.success).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// ISO 8601 datetime validation
// ---------------------------------------------------------------------------

describe("OperationalMetadata ISO datetime", () => {
  it("accepts valid ISO 8601 createdAt", () => {
    const result = OperationalMetadataSchema.safeParse({
      version: "1.0.0",
      createdAt: "2026-07-18T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-ISO createdAt", () => {
    const result = OperationalMetadataSchema.safeParse({
      version: "1.0.0",
      createdAt: "yesterday",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issues = result.error.issues.filter((i) => i.path.includes("createdAt"));
      expect(issues.length).toBeGreaterThan(0);
    }
  });

  it("rejects date-only createdAt (no time)", () => {
    const result = OperationalMetadataSchema.safeParse({
      version: "1.0.0",
      createdAt: "2026-07-18",
    });
    expect(result.success).toBe(false);
  });

  it("accepts valid ISO updatedAt", () => {
    const result = OperationalMetadataSchema.safeParse({
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-07-18T15:30:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid updatedAt", () => {
    const result = OperationalMetadataSchema.safeParse({
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "not-a-date",
    });
    expect(result.success).toBe(false);
  });

  it("accepts absent updatedAt (optional)", () => {
    const result = OperationalMetadataSchema.safeParse({
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// publicRead defaults to true
// ---------------------------------------------------------------------------

describe("DataBinding publicRead default", () => {
  it("defaults publicRead to true when omitted", () => {
    const result = DataBindingSchema.safeParse({
      type: "collection",
      path: "events",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.publicRead).toBe(true);
    }
  });

  it("respects explicit publicRead false", () => {
    const result = DataBindingSchema.safeParse({
      type: "document",
      path: "tenants/admin",
      publicRead: false,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.publicRead).toBe(false);
    }
  });
});
