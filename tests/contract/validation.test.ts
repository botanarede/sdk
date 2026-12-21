/**
 * Contract tests for collected two-stage validation.
 *
 * Structural errors collected in stable path order; semantic skipped when structural fails.
 * Semantic issues collected with registry compatibility checks.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { validate, createRegistry, type ComponentContract } from "../../src/core/index.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function validConfig(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tenantId: "test-tenant-001",
    name: "Test Tenant",
    features: { darkMode: true, analytics: false },
    pages: [
      {
        id: "home",
        title: "Home",
        route: "/",
        sections: [{ id: "hero", type: "HeroCarousel", slot: "main", props: { autoplay: true } }],
      },
    ],
    layouts: [{ id: "default-layout", slots: [{ id: "main" }] }],
    metadata: {
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    ...overrides,
  };
}

function makeContract(overrides: Partial<ComponentContract> = {}): ComponentContract {
  return {
    category: "section",
    configSchema: z.object({}),
    slots: ["main"],
    dataBinding: "none",
    declaredBehaviors: [],
    ...overrides,
  } as ComponentContract;
}

// ---------------------------------------------------------------------------
// Structural Validation
// ---------------------------------------------------------------------------

describe("validate — structural validation", () => {
  it("returns valid:true with no errors for a valid configuration", () => {
    const result = validate(validConfig());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("collects structural errors without throwing", () => {
    const input = { tenantId: 123, name: "" }; // Invalid types and missing fields
    const result = validate(input);

    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    // Never throws — this test passing proves no throw occurred
  });

  it("produces errors with path, code, and message fields", () => {
    // Missing required fields
    const input = { tenantId: "ab", name: "X", metadata: { version: "1" } };
    const result = validate(input);

    expect(result.valid).toBe(false);
    for (const err of result.errors) {
      expect(err).toHaveProperty("path");
      expect(err).toHaveProperty("code");
      expect(err).toHaveProperty("message");
      expect(typeof err.path).toBe("string");
      expect(typeof err.code).toBe("string");
      expect(typeof err.message).toBe("string");
    }
  });

  it("collects structural errors in stable path order across repeated runs", () => {
    const input = {
      tenantId: "INVALID",
      name: "",
      pages: "not-array",
      metadata: { version: "" },
    };

    const result1 = validate(input);
    const result2 = validate(input);
    const result3 = validate(input);

    expect(result1.errors).toEqual(result2.errors);
    expect(result2.errors).toEqual(result3.errors);
  });

  it("skips semantic checks when structural errors exist", () => {
    // Structurally invalid: no pages, bad tenantId
    const input = { tenantId: "X", name: "N" };
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result = validate(input, { registry });

    // Should have structural errors only — no MISSING_COMPONENT_REFERENCE etc.
    expect(result.valid).toBe(false);
    const semanticCodes = result.errors.filter(
      (e) =>
        e.code === "MISSING_COMPONENT_REFERENCE" ||
        e.code === "MISSING_LAYOUT_REFERENCE" ||
        e.code === "UNSUPPORTED_DATA_BINDING" ||
        e.code === "INVALID_FEATURE_REFERENCE",
    );
    expect(semanticCodes).toHaveLength(0);
  });

  it("returns warnings as empty array for structural failures", () => {
    const result = validate({});
    expect(result.warnings).toEqual([]);
  });

  it("never throws for any input including null, undefined, and primitives", () => {
    expect(() => validate(null)).not.toThrow();
    expect(() => validate(undefined)).not.toThrow();
    expect(() => validate(42)).not.toThrow();
    expect(() => validate("string")).not.toThrow();
    expect(() => validate([])).not.toThrow();
  });

  it("does not mutate caller input", () => {
    const input = validConfig();
    const snapshot = JSON.stringify(input);
    validate(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

// ---------------------------------------------------------------------------
// Semantic Validation
// ---------------------------------------------------------------------------

describe("validate — semantic validation", () => {
  it("detects missing layout references", () => {
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          layoutId: "nonexistent-layout",
          sections: [{ id: "hero", type: "HeroCarousel", slot: "main" }],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const layoutErrors = result.errors.filter((e) => e.code === "MISSING_LAYOUT_REFERENCE");
    expect(layoutErrors).toHaveLength(1);
    expect(layoutErrors[0].path).toBe("pages[0].layoutId");
    expect(layoutErrors[0].message).toContain("nonexistent-layout");
  });

  it("detects missing component type references against registry", () => {
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "s1", type: "UnknownComponent", slot: "main" }],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const compErrors = result.errors.filter((e) => e.code === "MISSING_COMPONENT_REFERENCE");
    expect(compErrors).toHaveLength(1);
    expect(compErrors[0].path).toBe("pages[0].sections[0].type");
    expect(compErrors[0].message).toContain("UnknownComponent");
  });

  it("detects unsupported data binding capabilities", () => {
    // Component supports "none" but section declares a binding
    const config = validConfig({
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
              binding: { type: "collection", path: "/items" },
            },
          ],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract({ dataBinding: "none" }) });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const bindingErrors = result.errors.filter((e) => e.code === "UNSUPPORTED_DATA_BINDING");
    expect(bindingErrors).toHaveLength(1);
    expect(bindingErrors[0].path).toBe("pages[0].sections[0].binding");
  });

  it("detects mismatched data binding type (collection vs document)", () => {
    const config = validConfig({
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
              binding: { type: "document", path: "/items/1" },
            },
          ],
        },
      ],
    });
    const registry = createRegistry({
      HeroCarousel: makeContract({ dataBinding: "collection" }),
    });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const bindingErrors = result.errors.filter((e) => e.code === "UNSUPPORTED_DATA_BINDING");
    expect(bindingErrors).toHaveLength(1);
  });

  it("allows matching data binding type", () => {
    const config = validConfig({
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
              binding: { type: "collection", path: "/items" },
            },
          ],
        },
      ],
    });
    const registry = createRegistry({
      HeroCarousel: makeContract({ dataBinding: "collection" }),
    });
    const result = validate(config, { registry });

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("detects invalid feature references in pages", () => {
    const config = validConfig({
      features: { darkMode: true },
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          feature: "nonExistentFeature",
          sections: [{ id: "hero", type: "HeroCarousel", slot: "main" }],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const featureErrors = result.errors.filter((e) => e.code === "INVALID_FEATURE_REFERENCE");
    expect(featureErrors).toHaveLength(1);
    expect(featureErrors[0].path).toBe("pages[0].feature");
  });

  it("detects invalid feature references in sections", () => {
    const config = validConfig({
      features: { darkMode: true },
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "hero", type: "HeroCarousel", slot: "main", feature: "unknownFeature" }],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const featureErrors = result.errors.filter((e) => e.code === "INVALID_FEATURE_REFERENCE");
    expect(featureErrors).toHaveLength(1);
    expect(featureErrors[0].path).toBe("pages[0].sections[0].feature");
  });

  it("skips component checks when no registry is provided", () => {
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "s1", type: "AnyComponent", slot: "main" }],
        },
      ],
    });
    // No registry — semantic skips component reference checks
    const result = validate(config);

    // Should pass (no registry means no component validation)
    const compErrors = result.errors.filter((e) => e.code === "MISSING_COMPONENT_REFERENCE");
    expect(compErrors).toHaveLength(0);
  });

  it("reports unused layouts as warnings", () => {
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "hero", type: "HeroCarousel", slot: "main" }],
        },
      ],
      layouts: [{ id: "unused-layout", slots: [{ id: "main" }] }],
    });
    const result = validate(config);

    expect(result.valid).toBe(true);
    const layoutWarnings = result.warnings.filter((w) => w.code === "UNUSED_LAYOUT");
    expect(layoutWarnings).toHaveLength(1);
    expect(layoutWarnings[0].message).toContain("unused-layout");
  });

  it("reports unused features as warnings", () => {
    const config = validConfig({
      features: { darkMode: true, unusedFeature: false },
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "hero", type: "HeroCarousel", slot: "main", feature: "darkMode" }],
        },
      ],
    });
    const result = validate(config);

    expect(result.valid).toBe(true);
    const featureWarnings = result.warnings.filter((w) => w.code === "UNUSED_FEATURE");
    expect(featureWarnings).toHaveLength(1);
    expect(featureWarnings[0].message).toContain("unusedFeature");
  });

  it("detects duplicate page IDs", () => {
    const config = validConfig({
      pages: [
        { id: "home", title: "Home", route: "/", sections: [] },
        { id: "home", title: "Home 2", route: "/home2", sections: [] },
      ],
    });
    const result = validate(config);

    expect(result.valid).toBe(false);
    const dupErrors = result.errors.filter((e) => e.code === "DUPLICATE_PAGE_ID");
    expect(dupErrors).toHaveLength(1);
    expect(dupErrors[0].path).toBe("pages[1].id");
  });

  it("detects duplicate layout IDs", () => {
    const config = validConfig({
      pages: [{ id: "home", title: "Home", route: "/", layoutId: "main-layout", sections: [] }],
      layouts: [
        { id: "main-layout", slots: [{ id: "main" }] },
        { id: "main-layout", slots: [{ id: "footer" }] },
      ],
    });
    const result = validate(config);

    expect(result.valid).toBe(false);
    const dupErrors = result.errors.filter((e) => e.code === "DUPLICATE_LAYOUT_ID");
    expect(dupErrors).toHaveLength(1);
    expect(dupErrors[0].path).toBe("layouts[1].id");
  });

  it("detects duplicate section IDs within a page", () => {
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [
            { id: "hero", type: "HeroCarousel", slot: "main" },
            { id: "hero", type: "HeroCarousel", slot: "main" },
          ],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const dupErrors = result.errors.filter((e) => e.code === "DUPLICATE_SECTION_ID");
    expect(dupErrors).toHaveLength(1);
    expect(dupErrors[0].path).toBe("pages[0].sections[1].id");
  });

  it("collects multiple semantic errors in stable order", () => {
    const config = validConfig({
      features: { darkMode: true },
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          layoutId: "missing-layout",
          sections: [
            { id: "s1", type: "UnknownA", slot: "main" },
            { id: "s2", type: "UnknownB", slot: "main", feature: "noSuchFeature" },
          ],
        },
        {
          id: "about",
          title: "About",
          route: "/about",
          feature: "missingFeature",
          sections: [],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result1 = validate(config, { registry });
    const result2 = validate(config, { registry });

    expect(result1.valid).toBe(false);
    expect(result1.errors.length).toBeGreaterThan(0);
    // Stable ordering
    expect(result1.errors).toEqual(result2.errors);
    expect(result1.warnings).toEqual(result2.warnings);
  });

  it("does not mutate caller input during semantic validation", () => {
    const config = validConfig({
      features: { darkMode: true },
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "hero", type: "HeroCarousel", slot: "main" }],
        },
      ],
    });
    const snapshot = JSON.stringify(config);
    const registry = createRegistry({ HeroCarousel: makeContract() });
    validate(config, { registry });
    expect(JSON.stringify(config)).toBe(snapshot);
  });

  it("detects duplicate page routes", () => {
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "hero", type: "HeroCarousel", slot: "main" }],
        },
        {
          id: "home-alt",
          title: "Home Alt",
          route: "/",
          sections: [{ id: "banner", type: "HeroCarousel", slot: "main" }],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const dupRoutes = result.errors.filter((e) => e.code === "DUPLICATE_PAGE_ROUTE");
    expect(dupRoutes).toHaveLength(1);
    expect(dupRoutes[0].path).toBe("pages[1].route");
  });

  it("detects invalid props against component configSchema", () => {
    const strictContract = makeContract({
      configSchema: z.object({
        autoplay: z.boolean(),
        speed: z.number().min(1),
      }),
    });
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "hero", type: "StrictComponent", slot: "main", props: { autoplay: "yes", speed: 0 } }],
        },
      ],
    });
    const registry = createRegistry({ StrictComponent: strictContract });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const propsErrors = result.errors.filter((e) => e.code === "INVALID_PROPS");
    expect(propsErrors.length).toBeGreaterThanOrEqual(2);
    expect(propsErrors.some((e) => e.path.includes("props.autoplay"))).toBe(true);
    expect(propsErrors.some((e) => e.path.includes("props.speed"))).toBe(true);
  });

  it("detects unsupported slot assignment", () => {
    const restrictedSlotContract = makeContract({
      slots: ["sidebar", "footer"],
    });
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "widget", type: "SidebarWidget", slot: "main" }],
        },
      ],
    });
    const registry = createRegistry({ SidebarWidget: restrictedSlotContract });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const slotErrors = result.errors.filter((e) => e.code === "UNSUPPORTED_SLOT");
    expect(slotErrors).toHaveLength(1);
    expect(slotErrors[0].path).toBe("pages[0].sections[0].slot");
    expect(slotErrors[0].message).toContain("sidebar");
    expect(slotErrors[0].message).toContain("footer");
  });

  it("detects unregistered defaultComponent in layout slots", () => {
    const config = validConfig({
      layouts: [
        {
          id: "main-layout",
          slots: [{ id: "main", defaultComponent: "NonExistentComponent" }],
        },
      ],
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          layoutId: "main-layout",
          sections: [{ id: "hero", type: "HeroCarousel", slot: "main" }],
        },
      ],
    });
    const registry = createRegistry({ HeroCarousel: makeContract() });
    const result = validate(config, { registry });

    expect(result.valid).toBe(false);
    const defaultCompErrors = result.errors.filter(
      (e) => e.code === "MISSING_COMPONENT_REFERENCE" && e.path.includes("defaultComponent"),
    );
    expect(defaultCompErrors).toHaveLength(1);
    expect(defaultCompErrors[0].path).toBe("layouts[0].slots[0].defaultComponent");
  });

  it("passes when component slot has empty contract.slots (no restrictions)", () => {
    // Empty slots array means no restrictions per ComponentContract docs
    const noRestriction = makeContract({ slots: [] });
    const config = validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "hero", type: "Flex", slot: "any-slot" }],
        },
      ],
    });
    const registry = createRegistry({ Flex: noRestriction });
    const result = validate(config, { registry });

    // No slot error expected
    const slotErrors = result.errors.filter((e) => e.code === "UNSUPPORTED_SLOT");
    expect(slotErrors).toHaveLength(0);
  });
});

describe("validate — missing behaviour handler warnings", () => {
  const configWith = (type: string) =>
    validConfig({
      pages: [
        {
          id: "home",
          title: "Home",
          route: "/",
          sections: [{ id: "hero", type, slot: "main", props: {} }],
        },
      ],
    });

  it("warns when a section declares a kind with no static handler, without refusing it", () => {
    const registry = createRegistry({
      DialogSection: makeContract({ declaredBehaviors: ["dialog-open"] }),
    });
    const result = validate(configWith("DialogSection"), { registry });
    expect(result.valid).toBe(true);
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ path: "pages[0].sections[0].type", code: "MISSING_BEHAVIOR_HANDLER" }),
    );
  });

  it("does not warn for a statically handled kind or a host-supplied kind", () => {
    const registry = createRegistry({
      ToastSection: makeContract({ declaredBehaviors: ["toast"] }),
      DialogSection: makeContract({ declaredBehaviors: ["dialog-open"] }),
    });
    const handled = validate(configWith("ToastSection"), { registry });
    expect(handled.warnings.filter((warning) => warning.code === "MISSING_BEHAVIOR_HANDLER")).toEqual([]);
    const hostSupplied = validate(configWith("DialogSection"), { registry, hostBehaviorKinds: ["dialog-open"] });
    expect(hostSupplied.warnings.filter((warning) => warning.code === "MISSING_BEHAVIOR_HANDLER")).toEqual([]);
  });
});
