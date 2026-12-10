/**
 * Tests for the canonical Tenant Configuration schema.
 *
 * Verifies:
 * - Valid configuration parses to a typed TenantConfiguration
 * - Malformed fields return path-specific Zod issues
 * - Parsed output is JSON-serializable
 * - Caller input is not mutated
 * - Feature keys remain explicit
 * - Source array order is preserved
 */
import { describe, expect, it } from "vitest";
import {
  TenantConfigurationSchema,
  PageSchema,
  SectionSchema,
  LayoutSchema,
  FeatureFlagsSchema,
  DataBindingSchema,
  OperationalMetadataSchema,
  type TenantConfiguration,
} from "../../src/schema/tenant-config.js";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function validConfig(): unknown {
  return {
    tenantId: "my-site",
    name: "My Site",
    description: "A test site",
    features: { darkMode: true, analytics: false },
    pages: [
      {
        id: "home",
        title: "Home",
        route: "/",
        sections: [
          { id: "hero", type: "HeroCarousel", slot: "main", props: { autoplay: true } },
          { id: "footer", type: "SiteFooter", slot: "footer" },
        ],
      },
      {
        id: "about",
        title: "About",
        route: "/about",
        layoutId: "default-layout",
        sections: [{ id: "content", type: "MarkdownPage" }],
        feature: "darkMode",
      },
    ],
    layouts: [
      {
        id: "default-layout",
        slots: [{ id: "header" }, { id: "main" }, { id: "footer" }],
      },
    ],
    metadata: {
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-07-18T12:00:00.000Z",
    },
  };
}

function minimalConfig(): unknown {
  return {
    tenantId: "minimal-site",
    name: "Minimal",
    pages: [{ id: "home", title: "Home", route: "/" }],
    metadata: { version: "1.0.0", createdAt: "2026-01-01T00:00:00.000Z" },
  };
}

// ---------------------------------------------------------------------------
// AC-1: Valid data returns a typed Tenant Configuration
// ---------------------------------------------------------------------------

describe("TenantConfigurationSchema — valid parsing (AC-1)", () => {
  it("parses a full valid configuration", () => {
    const result = TenantConfigurationSchema.safeParse(validConfig());
    expect(result.success).toBe(true);
    if (result.success) {
      const config: TenantConfiguration = result.data;
      expect(config.tenantId).toBe("my-site");
      expect(config.name).toBe("My Site");
      expect(config.features.darkMode).toBe(true);
      expect(config.pages).toHaveLength(2);
      expect(config.layouts).toHaveLength(1);
      expect(config.metadata.version).toBe("1.0.0");
    }
  });

  it("parses a minimal configuration with defaults applied", () => {
    const result = TenantConfigurationSchema.safeParse(minimalConfig());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.features).toEqual({});
      expect(result.data.layouts).toEqual([]);
      expect(result.data.pages[0].sections).toEqual([]);
    }
  });

  it("preserves page array order", () => {
    const config = validConfig() as Record<string, unknown>;
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.pages[0].id).toBe("home");
      expect(result.data.pages[1].id).toBe("about");
    }
  });

  it("preserves section array order within a page", () => {
    const config = validConfig() as Record<string, unknown>;
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(true);
    if (result.success) {
      const sections = result.data.pages[0].sections;
      expect(sections[0].id).toBe("hero");
      expect(sections[1].id).toBe("footer");
    }
  });

  it("accepts sections with data bindings", () => {
    const config = {
      ...(minimalConfig() as object),
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [
            {
              id: "events",
              type: "EventGrid",
              binding: {
                type: "collection",
                path: "events",
                query: { limit: 10, orderBy: "date", orderDirection: "desc" },
              },
            },
          ],
        },
      ],
    };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.pages[0].sections[0].binding?.type).toBe("collection");
      expect(result.data.pages[0].sections[0].binding?.query?.limit).toBe(10);
    }
  });
});

// ---------------------------------------------------------------------------
// AC-1: Malformed data returns path-specific Zod issues
// ---------------------------------------------------------------------------

describe("TenantConfigurationSchema — malformed input (AC-1)", () => {
  it("rejects missing tenantId with path-specific issue", () => {
    const config = { ...validConfig() as object, tenantId: undefined };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      const tenantIdIssues = result.error.issues.filter(
        (i) => i.path.length > 0 && i.path[0] === "tenantId",
      );
      expect(tenantIdIssues.length).toBeGreaterThan(0);
    }
  });

  it("rejects invalid tenantId with path-specific issue", () => {
    const config = { ...validConfig() as object, tenantId: "Invalid-Id" };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      const tenantIdIssues = result.error.issues.filter(
        (i) => i.path.length > 0 && i.path[0] === "tenantId",
      );
      expect(tenantIdIssues.length).toBeGreaterThan(0);
    }
  });

  it("rejects empty name with path-specific issue", () => {
    const config = { ...validConfig() as object, name: "" };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      const nameIssues = result.error.issues.filter(
        (i) => i.path.length > 0 && i.path[0] === "name",
      );
      expect(nameIssues.length).toBeGreaterThan(0);
    }
  });

  it("rejects empty pages array with path-specific issue", () => {
    const config = { ...validConfig() as object, pages: [] };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      const pageIssues = result.error.issues.filter(
        (i) => i.path.length > 0 && i.path[0] === "pages",
      );
      expect(pageIssues.length).toBeGreaterThan(0);
    }
  });

  it("rejects invalid page route with nested path", () => {
    const config = {
      ...validConfig() as object,
      pages: [{ id: "home", title: "Home", route: "no-slash" }],
    };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      const routeIssues = result.error.issues.filter(
        (i) => i.path.includes("route"),
      );
      expect(routeIssues.length).toBeGreaterThan(0);
    }
  });

  it("rejects invalid section component type (not PascalCase) with path", () => {
    const config = {
      ...minimalConfig() as object,
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "s1", type: "not-pascal" }],
        },
      ],
    };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      const typeIssues = result.error.issues.filter(
        (i) => i.path.includes("type"),
      );
      expect(typeIssues.length).toBeGreaterThan(0);
    }
  });

  it("rejects layout with no slots", () => {
    const config = {
      ...validConfig() as object,
      layouts: [{ id: "empty-layout", slots: [] }],
    };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      const slotIssues = result.error.issues.filter(
        (i) => i.path.includes("slots"),
      );
      expect(slotIssues.length).toBeGreaterThan(0);
    }
  });

  it("rejects missing metadata version", () => {
    const config = {
      ...validConfig() as object,
      metadata: { createdAt: "2026-01-01T00:00:00.000Z" },
    };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      const versionIssues = result.error.issues.filter(
        (i) => i.path.includes("version"),
      );
      expect(versionIssues.length).toBeGreaterThan(0);
    }
  });

  it("collects multiple issues without failing fast", () => {
    const config = {
      tenantId: "INVALID",
      name: "",
      pages: [],
      metadata: {},
    };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
    if (!result.success) {
      // Should collect issues for tenantId, name, pages, and metadata fields
      expect(result.error.issues.length).toBeGreaterThan(2);
    }
  });
});

// ---------------------------------------------------------------------------
// AC-2: JSON-serializable output and no caller mutation
// ---------------------------------------------------------------------------

describe("TenantConfigurationSchema — immutability and serializability (AC-2)", () => {
  it("parsed output is JSON-serializable", () => {
    const result = TenantConfigurationSchema.safeParse(validConfig());
    expect(result.success).toBe(true);
    if (result.success) {
      const serialized = JSON.stringify(result.data);
      const deserialized = JSON.parse(serialized);
      expect(deserialized).toEqual(result.data);
    }
  });

  it("caller input is not mutated after parsing", () => {
    const input = validConfig();
    const snapshot = JSON.stringify(input);

    TenantConfigurationSchema.safeParse(input);

    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("caller input is not mutated even when defaults are applied", () => {
    const input = minimalConfig() as Record<string, unknown>;
    const snapshot = JSON.stringify(input);

    const result = TenantConfigurationSchema.safeParse(input);
    expect(result.success).toBe(true);

    // The input should not have features or layouts added to it
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(input).not.toHaveProperty("features");
    expect(input).not.toHaveProperty("layouts");
  });

  it("feature keys remain explicit — not inferred from page references", () => {
    const input = {
      ...minimalConfig() as object,
      pages: [
        { id: "home", title: "Home", route: "/", feature: "someFeature" },
      ],
    };

    const result = TenantConfigurationSchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      // The features record should be empty (default) —
      // "someFeature" is NOT auto-added to features
      expect(result.data.features).toEqual({});
      expect(result.data.features).not.toHaveProperty("someFeature");
    }
  });

  it("multiple parses produce identical output", () => {
    const input = validConfig();
    const result1 = TenantConfigurationSchema.safeParse(input);
    const result2 = TenantConfigurationSchema.safeParse(input);

    expect(result1.success).toBe(true);
    expect(result2.success).toBe(true);
    if (result1.success && result2.success) {
      expect(JSON.stringify(result1.data)).toBe(JSON.stringify(result2.data));
    }
  });

  it("rejects null features (explicit null is not a valid record)", () => {
    const config = {
      ...(validConfig() as object),
      features: null,
    };
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(false);
  });

  it("handles undefined features by applying default empty record", () => {
    const config = validConfig() as Record<string, unknown>;
    delete config.features;
    const result = TenantConfigurationSchema.safeParse(config);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.features).toEqual({});
    }
  });
});

// ---------------------------------------------------------------------------
// Sub-schema tests
// ---------------------------------------------------------------------------

describe("PageSchema", () => {
  it("accepts a minimal valid page", () => {
    const result = PageSchema.safeParse({ id: "home", title: "Home", route: "/" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sections).toEqual([]);
    }
  });

  it("rejects page with empty id", () => {
    const result = PageSchema.safeParse({ id: "", title: "Home", route: "/" });
    expect(result.success).toBe(false);
  });
});

describe("SectionSchema", () => {
  it("accepts a minimal valid section", () => {
    const result = SectionSchema.safeParse({ id: "s1", type: "HeroCarousel" });
    expect(result.success).toBe(true);
  });

  it("rejects non-PascalCase type", () => {
    const result = SectionSchema.safeParse({ id: "s1", type: "heroCarousel" });
    expect(result.success).toBe(false);
  });

  it("rejects type starting with number", () => {
    const result = SectionSchema.safeParse({ id: "s1", type: "1Hero" });
    expect(result.success).toBe(false);
  });
});

describe("LayoutSchema", () => {
  it("accepts a valid layout", () => {
    const result = LayoutSchema.safeParse({
      id: "default",
      slots: [{ id: "main" }, { id: "footer" }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects layout with empty slots", () => {
    const result = LayoutSchema.safeParse({ id: "empty", slots: [] });
    expect(result.success).toBe(false);
  });
});

describe("FeatureFlagsSchema", () => {
  it("accepts empty features", () => {
    const result = FeatureFlagsSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts valid boolean flags", () => {
    const result = FeatureFlagsSchema.safeParse({ darkMode: true, analytics: false });
    expect(result.success).toBe(true);
  });

  it("rejects non-boolean values", () => {
    const result = FeatureFlagsSchema.safeParse({ darkMode: "yes" });
    expect(result.success).toBe(false);
  });
});

describe("DataBindingSchema", () => {
  it("accepts a minimal collection binding", () => {
    const result = DataBindingSchema.safeParse({ type: "collection", path: "events" });
    expect(result.success).toBe(true);
  });

  it("accepts a document binding", () => {
    const result = DataBindingSchema.safeParse({ type: "document", path: "tenants/my-site" });
    expect(result.success).toBe(true);
  });

  it("accepts a collection binding with full query", () => {
    const result = DataBindingSchema.safeParse({
      type: "collection",
      path: "events",
      query: {
        limit: 10,
        orderBy: "date",
        orderDirection: "desc",
        where: [{ field: "published", op: "==", value: true }],
      },
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty path", () => {
    const result = DataBindingSchema.safeParse({ type: "collection", path: "" });
    expect(result.success).toBe(false);
  });

  it("rejects invalid type", () => {
    const result = DataBindingSchema.safeParse({ type: "query", path: "events" });
    expect(result.success).toBe(false);
  });
});

describe("OperationalMetadataSchema", () => {
  it("accepts valid metadata", () => {
    const result = OperationalMetadataSchema.safeParse({
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing version", () => {
    const result = OperationalMetadataSchema.safeParse({
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty version", () => {
    const result = OperationalMetadataSchema.safeParse({
      version: "",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(result.success).toBe(false);
  });
});
