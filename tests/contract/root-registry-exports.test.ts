/**
 * Tests verifying registry exports from the root entry point.
 */
import { describe, expect, it } from "vitest";

describe("root entry registry exports", () => {
  it("exports createRegistry function", async () => {
    const root = await import("../../src/core/index.js");
    expect(typeof root.createRegistry).toBe("function");
  });

  it("exports extendRegistry function", async () => {
    const root = await import("../../src/core/index.js");
    expect(typeof root.extendRegistry).toBe("function");
  });

  it("exports RegistryCollisionError class", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.RegistryCollisionError).toBeDefined();
    const err = new root.RegistryCollisionError("Test");
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe("REGISTRY_COLLISION");
  });

  it("exports V1_COMPONENT_CONTRACTS record", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.V1_COMPONENT_CONTRACTS).toBeDefined();
    expect(Object.keys(root.V1_COMPONENT_CONTRACTS)).toHaveLength(24);
  });

  it("exports DataBindingSupportSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.DataBindingSupportSchema).toBeDefined();
    expect(root.DataBindingSupportSchema.safeParse("none").success).toBe(true);
  });

  it("exports BehaviorTypeSchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.BehaviorTypeSchema).toBeDefined();
    expect(root.BehaviorTypeSchema.safeParse("toast").success).toBe(true);
  });

  it("exports ComponentCategorySchema", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.ComponentCategorySchema).toBeDefined();
    expect(root.ComponentCategorySchema.safeParse("section").success).toBe(true);
  });

  it("exports individual component contracts", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.HeroCarouselContract).toBeDefined();
    expect(root.SiteFooterContract).toBeDefined();
    expect(root.ContactSectionConnectedContract).toBeDefined();
    expect(root.RadarSectionContract).toBeDefined();
    expect(root.ItemShowcaseContract).toBeDefined();
  });

  it("can create a registry through root imports", async () => {
    const root = await import("../../src/core/index.js");
    const registry = root.createRegistry(root.V1_COMPONENT_CONTRACTS);
    expect(registry.size).toBe(24);
    expect(registry.has("HeroCarousel")).toBe(true);
    expect(Object.isFrozen(registry)).toBe(true);
  });

  it("can extend a registry through root imports", async () => {
    const root = await import("../../src/core/index.js");
    const base = root.createRegistry({ Foo: root.HeroCarouselContract });
    const extended = root.extendRegistry(base, { Bar: root.SiteFooterContract });
    expect(extended.size).toBe(2);
  });

  it("collision error works through root imports", async () => {
    const root = await import("../../src/core/index.js");
    const base = root.createRegistry({ Foo: root.HeroCarouselContract });
    expect(() => root.extendRegistry(base, { Foo: root.SiteFooterContract })).toThrow(root.RegistryCollisionError);
  });
});
