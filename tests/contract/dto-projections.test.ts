/**
 * Contract tests for DTO projections.
 *
 * Tests: projectPublic, projectAdmin — pure projection functions
 * that produce context-specific views of a TenantConfiguration.
 */
import { describe, it, expect } from "vitest";
import { projectPublic, projectAdmin } from "../../src/dto/index.js";
import type { PublicTenantDTO, AdminTenantDTO } from "../../src/dto/index.js";
import type { TenantConfiguration } from "../../src/schema/index.js";

// ---------------------------------------------------------------------------
// Fixture: full configuration with all fields populated
// ---------------------------------------------------------------------------

const fullConfig: TenantConfiguration = {
  tenantId: "test-tenant-001",
  name: "Test Tenant",
  description: "A test site for DTO projection",
  features: { darkMode: true, analytics: false },
  pages: [
    {
      id: "home",
      title: "Home",
      route: "/",
      sections: [
        {
          id: "hero",
          type: "HeroCarousel",
          slot: "main",
          props: { autoplay: true },
        },
      ],
    },
    {
      id: "contact",
      title: "Contact",
      route: "/contact",
      sections: [
        {
          id: "form",
          type: "ContactSectionConnected",
          binding: {
            type: "document",
            path: "contacts/main",
            publicRead: true,
          },
        },
      ],
      feature: "contactEnabled",
    },
  ],
  layouts: [
    {
      id: "default-layout",
      slots: [{ id: "header" }, { id: "main" }, { id: "footer" }],
    },
  ],
  metadata: {
    version: "1.2.0",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-15T10:30:00.000Z",
    description: "Production configuration",
  },
};

// ---------------------------------------------------------------------------
// projectPublic
// ---------------------------------------------------------------------------

describe("projectPublic", () => {
  it("returns render-safe fields only", () => {
    const dto: PublicTenantDTO = projectPublic(fullConfig);

    // Identity and content fields are present
    expect(dto.tenantId).toBe("test-tenant-001");
    expect(dto.name).toBe("Test Tenant");
    expect(dto.features).toEqual({ darkMode: true, analytics: false });
    expect(dto.pages).toHaveLength(2);
    expect(dto.layouts).toHaveLength(1);
  });

  it("includes page sections with props and bindings", () => {
    const dto = projectPublic(fullConfig);
    const homePage = dto.pages[0];
    expect(homePage.sections).toHaveLength(1);
    expect(homePage.sections[0].type).toBe("HeroCarousel");
    expect(homePage.sections[0].props).toEqual({ autoplay: true });
  });

  it("excludes operational metadata", () => {
    const dto = projectPublic(fullConfig);
    // metadata should not appear on the public DTO
    expect((dto as unknown as Record<string, unknown>)["metadata"]).toBeUndefined();
  });

  it("excludes description (admin-level context)", () => {
    const dto = projectPublic(fullConfig);
    expect((dto as unknown as Record<string, unknown>)["description"]).toBeUndefined();
  });

  it("does not mutate the input configuration", () => {
    const clone = structuredClone(fullConfig);

    projectPublic(clone);

    // Original clone is unchanged
    expect(clone).toEqual(fullConfig);
  });

  it("produces a distinct object from the input", () => {
    const dto = projectPublic(fullConfig);
    // Mutating dto pages array should not affect input
    dto.pages.push({
      id: "extra",
      title: "Extra",
      route: "/extra",
      sections: [],
    });
    expect(fullConfig.pages).toHaveLength(2);
  });

  it("handles config with empty features and no layouts", () => {
    const minimal: TenantConfiguration = {
      tenantId: "minimal-001",
      name: "Minimal",
      features: {},
      pages: [{ id: "home", title: "Home", route: "/", sections: [] }],
      layouts: [],
      metadata: { version: "1.0.0", createdAt: "2026-01-01T00:00:00.000Z" },
    };
    const dto = projectPublic(minimal);
    expect(dto.tenantId).toBe("minimal-001");
    expect(dto.features).toEqual({});
    expect(dto.pages).toHaveLength(1);
    expect(dto.layouts).toEqual([]);
  });

  it("preserves page and section ordering", () => {
    const dto = projectPublic(fullConfig);
    expect(dto.pages[0].id).toBe("home");
    expect(dto.pages[1].id).toBe("contact");
  });

  it("deep-copies nested props so mutations do not affect input", () => {
    const config: TenantConfiguration = {
      ...fullConfig,
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [
            {
              id: "s1",
              type: "HeroCarousel",
              props: { items: [{ src: "a.jpg" }] },
            },
          ],
        },
      ],
    };
    const dto = projectPublic(config);
    // Mutate the DTO's nested props
    (dto.pages[0].sections[0].props!["items"] as Array<{ src: string }>)[0].src = "mutated.jpg";
    // Input unchanged
    expect((config.pages[0].sections[0].props!["items"] as Array<{ src: string }>)[0].src).toBe("a.jpg");
  });

  it("strips private binding fields (publicRead: false) from sections", () => {
    const configWithPrivateBinding: TenantConfiguration = {
      ...fullConfig,
      pages: [
        {
          id: "admin-page",
          title: "Admin",
          route: "/admin",
          sections: [
            {
              id: "private-data",
              type: "StructuredData",
              binding: {
                type: "collection",
                path: "admin/secrets",
                publicRead: false,
              },
            },
            {
              id: "public-data",
              type: "StructuredData",
              binding: {
                type: "collection",
                path: "public/items",
                publicRead: true,
              },
            },
          ],
        },
      ],
    };
    const dto = projectPublic(configWithPrivateBinding);
    const sections = dto.pages[0].sections;
    // Private binding section excluded
    expect(sections).toHaveLength(1);
    expect(sections[0].id).toBe("public-data");
  });
});

// ---------------------------------------------------------------------------
// projectAdmin
// ---------------------------------------------------------------------------

describe("projectAdmin", () => {
  it("includes administration metadata", () => {
    const dto: AdminTenantDTO = projectAdmin(fullConfig);

    expect(dto.metadata.version).toBe("1.2.0");
    expect(dto.metadata.createdAt).toBe("2026-01-01T00:00:00.000Z");
    expect(dto.metadata.updatedAt).toBe("2026-07-15T10:30:00.000Z");
    expect(dto.metadata.description).toBe("Production configuration");
  });

  it("includes site identity and description", () => {
    const dto = projectAdmin(fullConfig);
    expect(dto.tenantId).toBe("test-tenant-001");
    expect(dto.name).toBe("Test Tenant");
    expect(dto.description).toBe("A test site for DTO projection");
  });

  it("includes features, pages, and layouts", () => {
    const dto = projectAdmin(fullConfig);
    expect(dto.features).toEqual({ darkMode: true, analytics: false });
    expect(dto.pages).toHaveLength(2);
    expect(dto.layouts).toHaveLength(1);
  });

  it("does not mutate the input configuration", () => {
    const clone = structuredClone(fullConfig);

    projectAdmin(clone);

    expect(clone).toEqual(fullConfig);
  });

  it("produces a distinct object from the input", () => {
    const dto = projectAdmin(fullConfig);
    dto.pages.push({
      id: "extra",
      title: "Extra",
      route: "/extra",
      sections: [],
    });
    expect(fullConfig.pages).toHaveLength(2);
  });

  it("deep-copies nested section data so mutations do not affect input", () => {
    const config: TenantConfiguration = {
      ...fullConfig,
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [
            {
              id: "s1",
              type: "StructuredData",
              props: { nested: { deep: "original" } },
              binding: {
                type: "collection",
                path: "data/items",
                query: { where: [{ field: "status", op: "==" as const, value: "active" }] },
                publicRead: false,
              },
            },
          ],
        },
      ],
    };
    const dto = projectAdmin(config);
    // Mutate the DTO's nested binding query
    (dto.pages[0].sections[0].binding!.query!.where as Array<{ field: string; op: string; value: unknown }>)[0].value =
      "mutated";
    // Input unchanged
    expect(config.pages[0].sections[0].binding!.query!.where![0].value).toBe("active");
  });

  it("handles config without optional metadata fields", () => {
    const noOptional: TenantConfiguration = {
      tenantId: "no-optional-001",
      name: "No Optional",
      features: {},
      pages: [{ id: "home", title: "Home", route: "/", sections: [] }],
      layouts: [],
      metadata: { version: "1.0.0", createdAt: "2026-01-01T00:00:00.000Z" },
    };
    const dto = projectAdmin(noOptional);
    expect(dto.metadata.version).toBe("1.0.0");
    expect(dto.metadata.updatedAt).toBeUndefined();
    expect(dto.metadata.description).toBeUndefined();
    expect(dto.description).toBeUndefined();
  });

  it("performs no authorization or I/O (it is a pure synchronous function)", () => {
    // Design constraint verified by the function's signature and
    // the absence of async/Promise in its return type.
    const result = projectAdmin(fullConfig);
    expect(result).not.toBeInstanceOf(Promise);
    expect(result.tenantId).toBe("test-tenant-001");
  });

  it("includes all sections including private bindings (admin has full access)", () => {
    const configWithPrivateBinding: TenantConfiguration = {
      ...fullConfig,
      pages: [
        {
          id: "admin-page",
          title: "Admin",
          route: "/admin",
          sections: [
            {
              id: "private-data",
              type: "StructuredData",
              binding: {
                type: "collection",
                path: "admin/secrets",
                publicRead: false,
              },
            },
            {
              id: "public-data",
              type: "StructuredData",
              binding: {
                type: "collection",
                path: "public/items",
                publicRead: true,
              },
            },
          ],
        },
      ],
    };
    const dto = projectAdmin(configWithPrivateBinding);
    // Admin sees all sections
    expect(dto.pages[0].sections).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// Edge case: JSON round-trip handles non-serializable values gracefully
// ---------------------------------------------------------------------------

describe("DTO projections — JSON deep-copy safety", () => {
  it("projectPublic strips non-JSON-serializable values from props without throwing", () => {
    // Force non-serializable values into props to simulate edge case
    const configWithNonSerializable = {
      tenantId: "test-tenant-edge",
      name: "Edge Case Tenant",
      features: {},
      pages: [
        {
          id: "page1",
          title: "Page 1",
          route: "/",
          sections: [
            {
              id: "sec1",
              type: "TestBlock",
              props: {
                label: "safe",
                callback: () => "should be stripped",
                sym: Symbol("test"),
                nested: { fn: () => {}, value: 42 },
                undef: undefined,
              },
            },
          ],
        },
      ],
      layouts: [],
    } as unknown as TenantConfiguration;

    // Should not throw DataCloneError
    const dto = projectPublic(configWithNonSerializable);
    const props = dto.pages[0].sections[0].props!;

    // JSON round-trip strips functions, symbols, and undefined
    expect(props.label).toBe("safe");
    expect(props.callback).toBeUndefined();
    expect(props.sym).toBeUndefined();
    expect((props.nested as Record<string, unknown>).fn).toBeUndefined();
    expect((props.nested as Record<string, unknown>).value).toBe(42);
    expect("undef" in props).toBe(false);
  });

  it("projectAdmin strips non-JSON-serializable values from binding.query without throwing", () => {
    const configWithNonSerializable = {
      tenantId: "test-tenant-edge-2",
      name: "Edge Case Tenant 2",
      features: {},
      pages: [
        {
          id: "page1",
          title: "Page 1",
          route: "/",
          sections: [
            {
              id: "sec1",
              type: "TestBlock",
              binding: {
                type: "collection",
                path: "items/all",
                publicRead: true,
                query: {
                  limit: 10,
                  filter: () => true,
                  tag: Symbol("query"),
                },
              },
            },
          ],
        },
      ],
      layouts: [],
      metadata: { version: 1, createdAt: "2024-01-01T00:00:00Z" },
    } as unknown as TenantConfiguration;

    // Should not throw DataCloneError
    const dto = projectAdmin(configWithNonSerializable);
    const binding = dto.pages[0].sections[0].binding!;

    // JSON round-trip strips functions and symbols
    expect(binding.query!.limit).toBe(10);
    expect((binding.query as Record<string, unknown>).filter).toBeUndefined();
    expect((binding.query as Record<string, unknown>).tag).toBeUndefined();
  });
});
