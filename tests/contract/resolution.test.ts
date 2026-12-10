/**
 * Tests for resolve — deterministic page resolution.
 */
import { describe, it, expect } from "vitest";
import { resolve } from "../../src/resolution/resolve.js";
import { createRegistry } from "../../src/registry/component-registry.js";
import type { ComponentContract } from "../../src/registry/component-contract.js";
import type { TenantConfiguration } from "../../src/schema/tenant-config.js";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Test Fixtures
// ---------------------------------------------------------------------------

function makeContract(overrides: Partial<ComponentContract> = {}): ComponentContract {
  return {
    category: "section",
    configSchema: z.record(z.string(), z.any()),
    slots: [],
    dataBinding: "none",
    declaredBehaviors: [],
    ...overrides,
  };
}

function makeConfig(overrides: Partial<TenantConfiguration> = {}): TenantConfiguration {
  return {
    tenantId: "test-tenant",
    name: "Test Tenant",
    features: {},
    pages: [
      {
        id: "home",
        title: "Home",
        route: "/",
        sections: [
          { id: "hero", type: "HeroCarousel", props: { autoplay: true } },
        ],
      },
    ],
    layouts: [],
    metadata: {
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    ...overrides,
  } as TenantConfiguration;
}

const heroContract = makeContract({
  declaredBehaviors: ["route-navigate", "fullscreen-media"],
});

const footerContract = makeContract({
  slots: ["footer"],
  declaredBehaviors: ["external-link"],
});

const sidebarContract = makeContract({
  slots: ["sidebar", "main"],
});

const registry = createRegistry({
  HeroCarousel: heroContract,
  SiteFooter: footerContract,
  Sidebar: sidebarContract,
  MarkdownPage: makeContract({ dataBinding: "content" }),
});

// ---------------------------------------------------------------------------
// Basic Resolution
// ---------------------------------------------------------------------------

describe("resolve", () => {
  describe("basic resolution", () => {
    it("resolves a simple route to a plan with instances in main slot", () => {
      const config = makeConfig();
      const plan = resolve(config, "/", registry);

      expect(plan.empty).toBe(false);
      expect(plan.pageId).toBe("home");
      expect(plan.route).toBe("/");
      expect(plan.layoutId).toBe(null);
      expect(plan.slots).toHaveLength(1);
      expect(plan.slots[0].slotId).toBe("main");
      expect(plan.slots[0].instances).toHaveLength(1);
      expect(plan.slots[0].instances[0].sectionId).toBe("hero");
      expect(plan.slots[0].instances[0].componentType).toBe("HeroCarousel");
      expect(plan.slots[0].instances[0].props).toEqual({ autoplay: true });
      expect(plan.slots[0].instances[0].binding).toBe(null);
      expect(plan.slots[0].instances[0].declaredBehaviors).toEqual([
        "route-navigate",
        "fullscreen-media",
      ]);
      expect(plan.diagnostics).toHaveLength(0);
    });

    it("resolves a page with no sections to an empty plan", () => {
      const config = makeConfig({
        pages: [{ id: "empty", title: "Empty", route: "/empty", sections: [] }],
      });
      const plan = resolve(config, "/empty", registry);

      expect(plan.empty).toBe(true);
      expect(plan.pageId).toBe("empty");
      expect(plan.slots).toHaveLength(0);
      expect(plan.diagnostics).toHaveLength(0);
    });

    it("resolves props as a frozen copy", () => {
      const config = makeConfig();
      const plan = resolve(config, "/", registry);

      expect(Object.isFrozen(plan.slots[0].instances[0].props)).toBe(true);
    });

    it("resolves with no registry — instances have empty declaredBehaviors", () => {
      const config = makeConfig();
      const plan = resolve(config, "/");

      expect(plan.empty).toBe(false);
      expect(plan.slots[0].instances[0].declaredBehaviors).toEqual([]);
    });
  });

  // ---------------------------------------------------------------------------
  // Page Not Found
  // ---------------------------------------------------------------------------

  describe("page not found", () => {
    it("returns an empty plan with PAGE_NOT_FOUND diagnostic", () => {
      const config = makeConfig();
      const plan = resolve(config, "/nonexistent", registry);

      expect(plan.empty).toBe(true);
      expect(plan.pageId).toBe("");
      expect(plan.route).toBe("/nonexistent");
      expect(plan.layoutId).toBe(null);
      expect(plan.slots).toHaveLength(0);
      expect(plan.diagnostics).toHaveLength(1);
      expect(plan.diagnostics[0].code).toBe("PAGE_NOT_FOUND");
    });

    it("never returns null for a missing route", () => {
      const config = makeConfig();
      const plan = resolve(config, "/missing");
      expect(plan).not.toBeNull();
      expect(plan).toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // Feature Gates
  // ---------------------------------------------------------------------------

  describe("feature gates", () => {
    it("returns empty plan with PAGE_DISABLED diagnostic for disabled page", () => {
      const config = makeConfig({
        features: { premium: false },
        pages: [
          {
            id: "premium-page",
            title: "Premium",
            route: "/premium",
            feature: "premium",
            sections: [{ id: "s1", type: "HeroCarousel" }],
          },
        ],
      });

      const plan = resolve(config, "/premium", registry);

      expect(plan.empty).toBe(true);
      expect(plan.pageId).toBe("");
      expect(plan.diagnostics).toHaveLength(1);
      expect(plan.diagnostics[0].code).toBe("PAGE_DISABLED");
      expect(plan.diagnostics[0].message).toContain("premium-page");
      expect(plan.diagnostics[0].message).toContain("premium");
    });

    it("resolves normally for enabled page", () => {
      const config = makeConfig({
        features: { premium: true },
        pages: [
          {
            id: "premium-page",
            title: "Premium",
            route: "/premium",
            feature: "premium",
            sections: [{ id: "s1", type: "HeroCarousel" }],
          },
        ],
      });

      const plan = resolve(config, "/premium", registry);

      expect(plan.empty).toBe(false);
      expect(plan.pageId).toBe("premium-page");
    });

    it("excludes disabled sections with SECTION_DISABLED diagnostic", () => {
      const config = makeConfig({
        features: { darkMode: false, analytics: true },
        pages: [
          {
            id: "home",
            title: "Home",
            route: "/",
            sections: [
              { id: "s1", type: "HeroCarousel" },
              { id: "s2", type: "HeroCarousel", feature: "darkMode" },
              { id: "s3", type: "HeroCarousel", feature: "analytics" },
            ],
          },
        ],
      });

      const plan = resolve(config, "/", registry);

      expect(plan.empty).toBe(false);
      expect(plan.slots[0].instances).toHaveLength(2);
      expect(plan.slots[0].instances[0].sectionId).toBe("s1");
      expect(plan.slots[0].instances[1].sectionId).toBe("s3");
      expect(plan.diagnostics).toHaveLength(1);
      expect(plan.diagnostics[0].code).toBe("SECTION_DISABLED");
      expect(plan.diagnostics[0].message).toContain("s2");
    });

    it("treats undeclared feature reference as disabled", () => {
      const config = makeConfig({
        features: {},
        pages: [
          {
            id: "home",
            title: "Home",
            route: "/",
            feature: "nonexistent",
            sections: [],
          },
        ],
      });

      const plan = resolve(config, "/", registry);
      expect(plan.empty).toBe(true);
      expect(plan.diagnostics[0].code).toBe("PAGE_DISABLED");
    });

    it("never throws for a disabled page", () => {
      const config = makeConfig({
        features: { disabled: false },
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            feature: "disabled",
            sections: [],
          },
        ],
      });

      expect(() => resolve(config, "/p1", registry)).not.toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // Layout Resolution
  // ---------------------------------------------------------------------------

  describe("layout resolution", () => {
    it("resolves layout id from page layoutId", () => {
      const config = makeConfig({
        pages: [
          {
            id: "about",
            title: "About",
            route: "/about",
            layoutId: "two-column",
            sections: [
              { id: "s1", type: "HeroCarousel", slot: "main" },
              { id: "s2", type: "SiteFooter", slot: "footer" },
            ],
          },
        ],
        layouts: [
          {
            id: "two-column",
            slots: [{ id: "main" }, { id: "sidebar" }, { id: "footer" }],
          },
        ],
      });

      const plan = resolve(config, "/about", registry);

      expect(plan.layoutId).toBe("two-column");
      expect(plan.slots).toHaveLength(2);
      // Slots in layout order: main, then footer
      expect(plan.slots[0].slotId).toBe("main");
      expect(plan.slots[1].slotId).toBe("footer");
    });

    it("emits MISSING_LAYOUT_REFERENCE diagnostic for missing layout", () => {
      const config = makeConfig({
        pages: [
          {
            id: "about",
            title: "About",
            route: "/about",
            layoutId: "nonexistent",
            sections: [{ id: "s1", type: "HeroCarousel" }],
          },
        ],
      });

      const plan = resolve(config, "/about", registry);

      expect(plan.layoutId).toBe(null);
      expect(plan.diagnostics.some((d) => d.code === "MISSING_LAYOUT_REFERENCE")).toBe(
        true,
      );
      // No implicit fallback — plan is empty
      expect(plan.empty).toBe(true);
      expect(plan.slots).toHaveLength(0);
    });

    it("preserves layout slot order in output", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "custom",
            sections: [
              { id: "s1", type: "HeroCarousel", slot: "footer" },
              { id: "s2", type: "HeroCarousel", slot: "header" },
              { id: "s3", type: "HeroCarousel", slot: "main" },
            ],
          },
        ],
        layouts: [
          {
            id: "custom",
            slots: [{ id: "header" }, { id: "main" }, { id: "footer" }],
          },
        ],
      });

      const plan = resolve(config, "/p1", registry);

      expect(plan.slots[0].slotId).toBe("header");
      expect(plan.slots[1].slotId).toBe("main");
      expect(plan.slots[2].slotId).toBe("footer");
    });
  });

  // ---------------------------------------------------------------------------
  // Slot Merge (Non-Strict and Strict)
  // ---------------------------------------------------------------------------

  describe("slot merge — non-strict (default)", () => {
    it("appends unreferenced sections to main in page order", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "narrow",
            sections: [
              { id: "s1", type: "HeroCarousel", slot: "sidebar" },
              { id: "s2", type: "HeroCarousel", slot: "unknown-slot" },
              { id: "s3", type: "HeroCarousel" },
            ],
          },
        ],
        layouts: [
          {
            id: "narrow",
            slots: [{ id: "sidebar" }],
          },
        ],
      });

      const plan = resolve(config, "/p1", registry);

      // s1 → sidebar, s2 → main (appended), s3 → main (default slot, appended)
      const sidebarSlot = plan.slots.find((s) => s.slotId === "sidebar");
      const mainSlot = plan.slots.find((s) => s.slotId === "main");

      expect(sidebarSlot).toBeDefined();
      expect(sidebarSlot!.instances).toHaveLength(1);
      expect(sidebarSlot!.instances[0].sectionId).toBe("s1");

      expect(mainSlot).toBeDefined();
      expect(mainSlot!.instances).toHaveLength(2);
      expect(mainSlot!.instances[0].sectionId).toBe("s2");
      expect(mainSlot!.instances[1].sectionId).toBe("s3");
    });

    it("creates main slot dynamically when layout lacks it", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "no-main",
            sections: [{ id: "s1", type: "HeroCarousel" }],
          },
        ],
        layouts: [{ id: "no-main", slots: [{ id: "sidebar" }] }],
      });

      const plan = resolve(config, "/p1", registry);

      const mainSlot = plan.slots.find((s) => s.slotId === "main");
      expect(mainSlot).toBeDefined();
      expect(mainSlot!.instances[0].sectionId).toBe("s1");
    });

    it("emits UNSUPPORTED_SLOT when footer-only component falls back to main", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "narrow",
            sections: [
              // SiteFooter supports only "footer" slot, targets unknown "xyz"
              { id: "s1", type: "SiteFooter", slot: "xyz" },
            ],
          },
        ],
        layouts: [{ id: "narrow", slots: [{ id: "sidebar" }] }],
      });

      const plan = resolve(config, "/p1", registry);

      // Should be appended to main (non-strict) but with UNSUPPORTED_SLOT diagnostic
      const mainSlot = plan.slots.find((s) => s.slotId === "main");
      expect(mainSlot).toBeDefined();
      expect(mainSlot!.instances[0].sectionId).toBe("s1");
      expect(plan.diagnostics.some((d) => d.code === "UNSUPPORTED_SLOT")).toBe(true);
    });
  });

  describe("slot merge — strict mode", () => {
    it("emits UNREFERENCED_SECTION_STRICT diagnostic for unknown slot", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "narrow",
            sections: [
              { id: "s1", type: "HeroCarousel", slot: "sidebar" },
              { id: "s2", type: "HeroCarousel", slot: "unknown-slot" },
            ],
          },
        ],
        layouts: [{ id: "narrow", slots: [{ id: "sidebar" }] }],
      });

      const plan = resolve(config, "/p1", registry, { strict: true });

      expect(plan.diagnostics.some((d) => d.code === "UNREFERENCED_SECTION_STRICT")).toBe(
        true,
      );
      // s2 is NOT included in the plan
      const allInstances = plan.slots.flatMap((s) => s.instances);
      expect(allInstances.find((i) => i.sectionId === "s2")).toBeUndefined();
    });

    it("emits diagnostic for section targeting default main when layout lacks main slot", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "no-main",
            sections: [{ id: "s1", type: "HeroCarousel" }],
          },
        ],
        layouts: [{ id: "no-main", slots: [{ id: "sidebar" }] }],
      });

      const plan = resolve(config, "/p1", registry, { strict: true });

      expect(plan.diagnostics.some((d) => d.code === "UNREFERENCED_SECTION_STRICT")).toBe(
        true,
      );
      expect(plan.slots.flatMap((s) => s.instances)).toHaveLength(0);
    });

    it("allows sections targeting declared layout slots", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "two-slot",
            sections: [
              { id: "s1", type: "HeroCarousel", slot: "main" },
              { id: "s2", type: "HeroCarousel", slot: "footer" },
            ],
          },
        ],
        layouts: [{ id: "two-slot", slots: [{ id: "main" }, { id: "footer" }] }],
      });

      const plan = resolve(config, "/p1", registry, { strict: true });

      expect(plan.diagnostics).toHaveLength(0);
      expect(plan.slots).toHaveLength(2);
    });
  });

  // ---------------------------------------------------------------------------
  // Missing References
  // ---------------------------------------------------------------------------

  describe("missing references", () => {
    it("emits MISSING_COMPONENT_REFERENCE for unregistered type", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            sections: [{ id: "s1", type: "UnknownComponent" }],
          },
        ],
      });

      const plan = resolve(config, "/p1", registry);

      expect(plan.diagnostics.some((d) => d.code === "MISSING_COMPONENT_REFERENCE")).toBe(
        true,
      );
      // Still includes the instance with empty behaviors
      expect(plan.slots[0].instances[0].sectionId).toBe("s1");
      expect(plan.slots[0].instances[0].declaredBehaviors).toEqual([]);
    });

    it("emits UNSUPPORTED_SLOT for component slot restriction", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "layout",
            sections: [
              // SiteFooter only supports "footer" slot, but we put it in "main"
              { id: "s1", type: "SiteFooter", slot: "main" },
            ],
          },
        ],
        layouts: [{ id: "layout", slots: [{ id: "main" }, { id: "footer" }] }],
      });

      const plan = resolve(config, "/p1", registry);

      expect(plan.diagnostics.some((d) => d.code === "UNSUPPORTED_SLOT")).toBe(true);
      // Instance is still included (diagnostic is informational)
      expect(plan.slots[0].instances[0].sectionId).toBe("s1");
    });
  });

  // ---------------------------------------------------------------------------
  // Data Bindings
  // ---------------------------------------------------------------------------

  describe("data bindings", () => {
    it("resolves section binding into the instance", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            sections: [
              {
                id: "s1",
                type: "MarkdownPage",
                binding: {
                  type: "collection",
                  path: "events",
                  publicRead: true,
                  query: { limit: 10, orderBy: "date", orderDirection: "desc" },
                },
              },
            ],
          },
        ],
      });

      const plan = resolve(config, "/p1", registry);

      expect(plan.slots[0].instances[0].binding).toEqual({
        type: "collection",
        path: "events",
        publicRead: true,
        query: { limit: 10, orderBy: "date", orderDirection: "desc" },
      });
    });

    it("sets binding to null when section has no binding", () => {
      const config = makeConfig();
      const plan = resolve(config, "/", registry);
      expect(plan.slots[0].instances[0].binding).toBe(null);
    });
  });

  // ---------------------------------------------------------------------------
  // Determinism and Immutability
  // ---------------------------------------------------------------------------

  describe("determinism and immutability", () => {
    it("produces deeply equal plans for repeated runs with same inputs", () => {
      const config = makeConfig({
        features: { darkMode: true, analytics: false },
        pages: [
          {
            id: "home",
            title: "Home",
            route: "/",
            sections: [
              { id: "s1", type: "HeroCarousel", props: { autoplay: true } },
              { id: "s2", type: "HeroCarousel", feature: "analytics" },
              { id: "s3", type: "HeroCarousel", feature: "darkMode" },
            ],
          },
        ],
      });

      const plan1 = resolve(config, "/", registry);
      const plan2 = resolve(config, "/", registry);

      expect(plan1).toEqual(plan2);
    });

    it("does not mutate the input configuration", () => {
      const config = makeConfig({
        pages: [
          {
            id: "home",
            title: "Home",
            route: "/",
            sections: [
              { id: "s1", type: "HeroCarousel", props: { key: "value" } },
            ],
          },
        ],
      });

      const configBefore = JSON.parse(JSON.stringify(config));
      resolve(config, "/", registry);
      expect(config).toEqual(configBefore);
    });

    it("does not mutate the registry", () => {
      const config = makeConfig();
      const keysBefore = [...registry.keys()];
      resolve(config, "/", registry);
      expect(registry.keys()).toEqual(keysBefore);
    });

    it("returns frozen plan object", () => {
      const config = makeConfig();
      const plan = resolve(config, "/", registry);

      expect(Object.isFrozen(plan)).toBe(true);
      expect(Object.isFrozen(plan.slots)).toBe(true);
      expect(Object.isFrozen(plan.diagnostics)).toBe(true);
    });

    it("empty plan is also frozen", () => {
      const config = makeConfig();
      const plan = resolve(config, "/nonexistent", registry);

      expect(Object.isFrozen(plan)).toBe(true);
      expect(Object.isFrozen(plan.slots)).toBe(true);
      expect(Object.isFrozen(plan.diagnostics)).toBe(true);
    });

    it("resolved binding is a frozen copy independent of config", () => {
      const binding = {
        type: "collection" as const,
        path: "events",
        publicRead: true,
      };
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            sections: [{ id: "s1", type: "MarkdownPage", binding }],
          },
        ],
      });

      const plan = resolve(config, "/p1", registry);
      const resolvedBinding = plan.slots[0].instances[0].binding;

      expect(resolvedBinding).not.toBe(binding); // different reference
      expect(Object.isFrozen(resolvedBinding)).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // Multiple sections ordering
  // ---------------------------------------------------------------------------

  describe("section ordering", () => {
    it("preserves page order within each slot", () => {
      const config = makeConfig({
        pages: [
          {
            id: "home",
            title: "Home",
            route: "/",
            sections: [
              { id: "s1", type: "HeroCarousel" },
              { id: "s2", type: "HeroCarousel" },
              { id: "s3", type: "HeroCarousel" },
            ],
          },
        ],
      });

      const plan = resolve(config, "/", registry);
      const ids = plan.slots[0].instances.map((i) => i.sectionId);
      expect(ids).toEqual(["s1", "s2", "s3"]);
    });
  });

  // ---------------------------------------------------------------------------
  // No layout fallback to main
  // ---------------------------------------------------------------------------

  describe("no layout", () => {
    it("uses a single main slot when no layout is specified", () => {
      const config = makeConfig({
        pages: [
          {
            id: "home",
            title: "Home",
            route: "/",
            sections: [
              { id: "s1", type: "HeroCarousel" },
              { id: "s2", type: "HeroCarousel", slot: "main" },
            ],
          },
        ],
      });

      const plan = resolve(config, "/", registry);

      expect(plan.layoutId).toBe(null);
      expect(plan.slots).toHaveLength(1);
      expect(plan.slots[0].slotId).toBe("main");
      expect(plan.slots[0].instances).toHaveLength(2);
    });
  });

  // ---------------------------------------------------------------------------
  // Never throws, never returns null
  // ---------------------------------------------------------------------------

  describe("never throws, never returns null", () => {
    it("does not throw for any combination of missing data", () => {
      const config = makeConfig({
        pages: [
          {
            id: "p1",
            title: "P1",
            route: "/p1",
            layoutId: "missing",
            sections: [
              { id: "s1", type: "Missing", slot: "nonexistent", feature: "gone" },
            ],
          },
        ],
      });

      expect(() => resolve(config, "/p1", registry)).not.toThrow();
      expect(() => resolve(config, "/nonexistent", registry)).not.toThrow();
    });

    it("always returns a plan object, never null or undefined", () => {
      const config = makeConfig();
      const plan1 = resolve(config, "/");
      const plan2 = resolve(config, "/missing");

      expect(plan1).toBeDefined();
      expect(plan1).not.toBeNull();
      expect(plan2).toBeDefined();
      expect(plan2).not.toBeNull();
    });
  });
});
