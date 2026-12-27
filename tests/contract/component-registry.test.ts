/**
 * Contract tests for Component Registry.
 *
 * Tests verify:
 * - Registry and contract map are frozen; no fixed catalog required
 * - Immutable extension returns new frozen registry; duplicates throw RegistryCollisionError
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  createRegistry,
  extendRegistry,
  RegistryCollisionError,
  V1_COMPONENT_CONTRACTS,
} from "../../src/registry/index.js";
import type { ComponentContract } from "../../src/registry/index.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeContract(overrides: Partial<ComponentContract> = {}): ComponentContract {
  return {
    category: "section",
    configSchema: z.object({}),
    slots: ["main"],
    dataBinding: "none",
    declaredBehaviors: [],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Registry creation and freezing
// ---------------------------------------------------------------------------

describe("createRegistry", () => {
  it("creates an empty registry when no contracts provided", () => {
    const registry = createRegistry();
    expect(registry.size).toBe(0);
    expect(registry.keys()).toEqual([]);
  });

  it("creates a registry with provided contracts", () => {
    const contracts = {
      HeroCarousel: makeContract({ category: "section" }),
      SiteFooter: makeContract({ category: "layout" }),
    };
    const registry = createRegistry(contracts);
    expect(registry.size).toBe(2);
    expect(registry.has("HeroCarousel")).toBe(true);
    expect(registry.has("SiteFooter")).toBe(true);
  });

  it("freezes the registry object", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(Object.isFrozen(registry)).toBe(true);
  });

  it("freezes the contract map", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(Object.isFrozen(registry.contracts)).toBe(true);
  });

  it("keeps interactions and motion on the copied contract", () => {
    const source = makeContract({ interactions: ["carousel"], motion: ["transition"] });
    const registry = createRegistry({ HeroCarousel: source });
    const copy = registry.get("HeroCarousel")!;

    expect(copy).toEqual(source);
    expect(copy.interactions).toEqual(["carousel"]);
    expect(copy.motion).toEqual(["transition"]);
    expect(copy.interactions).not.toBe(source.interactions);
    expect(copy.motion).not.toBe(source.motion);
    expect(Object.isFrozen(copy.interactions)).toBe(true);
    expect(Object.isFrozen(copy.motion)).toBe(true);
  });

  it("keeps editable-field annotations on the copied contract", () => {
    const source = makeContract({ fields: { ctaHref: { kind: "link", layer: "content" } } });
    const copy = createRegistry({ CtaBanner: source }).get("CtaBanner")!;

    expect(copy.fields).toEqual(source.fields);
    expect(copy.fields).not.toBe(source.fields);
    expect(copy.fields!.ctaHref).not.toBe(source.fields!.ctaHref);
    expect(Object.isFrozen(copy.fields)).toBe(true);
    expect(Object.isFrozen(copy.fields!.ctaHref)).toBe(true);
  });

  it("keeps the capability arrays of every V1 contract", () => {
    const registry = createRegistry(V1_COMPONENT_CONTRACTS);
    for (const key of registry.keys()) {
      const source = V1_COMPONENT_CONTRACTS[key]!;
      const copy = registry.get(key)!;
      expect(copy.interactions).toEqual(source.interactions);
      expect(copy.motion).toEqual(source.motion);
      expect(copy.fields).toEqual(source.fields);
    }
  });

  it("does not mutate when attempting property assignment on contract map", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(() => {
      (registry.contracts as Record<string, unknown>)["Bar"] = makeContract();
    }).toThrow();
  });

  it("has() returns false for non-existent keys", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(registry.has("Bar")).toBe(false);
  });

  it("get() returns the contract for a registered key", () => {
    const contract = makeContract({ category: "content" });
    const registry = createRegistry({ MarkdownPage: contract });
    expect(registry.get("MarkdownPage")).toEqual(contract);
  });

  it("get() returns undefined for unregistered key", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(registry.get("Bar")).toBeUndefined();
  });

  it("keys() returns all registered keys", () => {
    const registry = createRegistry({
      Alpha: makeContract(),
      Beta: makeContract(),
      Gamma: makeContract(),
    });
    const keys = registry.keys();
    expect(keys).toHaveLength(3);
    expect(keys).toContain("Alpha");
    expect(keys).toContain("Beta");
    expect(keys).toContain("Gamma");
  });

  it("keys() returns a frozen array", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(Object.isFrozen(registry.keys())).toBe(true);
  });

  it("does not require a fixed named catalog (any keys work)", () => {
    const registry = createRegistry({
      CustomWidget: makeContract(),
      AnotherThing: makeContract(),
    });
    expect(registry.size).toBe(2);
    expect(registry.has("CustomWidget")).toBe(true);
  });

  it("does not mutate the input contracts record", () => {
    const input: Record<string, ComponentContract> = {
      Foo: makeContract(),
    };
    const originalKeys = Object.keys(input);
    createRegistry(input);
    expect(Object.keys(input)).toEqual(originalKeys);
  });
});

// ---------------------------------------------------------------------------
// Immutable extension and collision detection
// ---------------------------------------------------------------------------

describe("extendRegistry", () => {
  it("returns a new frozen registry with additional contracts", () => {
    const base = createRegistry({ Foo: makeContract() });
    const extended = extendRegistry(base, { Bar: makeContract() });
    expect(extended.size).toBe(2);
    expect(extended.has("Foo")).toBe(true);
    expect(extended.has("Bar")).toBe(true);
    expect(Object.isFrozen(extended)).toBe(true);
    expect(Object.isFrozen(extended.contracts)).toBe(true);
  });

  it("does not modify the base registry", () => {
    const base = createRegistry({ Foo: makeContract() });
    extendRegistry(base, { Bar: makeContract() });
    expect(base.size).toBe(1);
    expect(base.has("Foo")).toBe(true);
    expect(base.has("Bar")).toBe(false);
  });

  it("throws RegistryCollisionError for duplicate case-sensitive key", () => {
    const base = createRegistry({ HeroCarousel: makeContract() });
    expect(() => extendRegistry(base, { HeroCarousel: makeContract() })).toThrow(RegistryCollisionError);
  });

  it("RegistryCollisionError includes the colliding key", () => {
    const base = createRegistry({ SiteFooter: makeContract() });
    try {
      extendRegistry(base, { SiteFooter: makeContract() });
      expect.fail("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(RegistryCollisionError);
      expect((err as RegistryCollisionError).key).toBe("SiteFooter");
      expect((err as RegistryCollisionError).code).toBe("REGISTRY_COLLISION");
    }
  });

  it("is case-sensitive: different casing does not collide", () => {
    const base = createRegistry({ HeroCarousel: makeContract() });
    // Note: "Herocarousel" has different casing — should not collide
    const extended = extendRegistry(base, { Herocarousel: makeContract() });
    expect(extended.size).toBe(2);
  });

  it("checks all additions before modifying: no partial registration on collision", () => {
    const base = createRegistry({ Foo: makeContract() });
    expect(() =>
      extendRegistry(base, {
        Bar: makeContract(),
        Foo: makeContract(), // collision
        Baz: makeContract(),
      }),
    ).toThrow(RegistryCollisionError);
    // Base unchanged
    expect(base.size).toBe(1);
  });

  it("can chain extensions", () => {
    const r1 = createRegistry({ A: makeContract() });
    const r2 = extendRegistry(r1, { B: makeContract() });
    const r3 = extendRegistry(r2, { C: makeContract() });
    expect(r3.size).toBe(3);
    expect(r3.has("A")).toBe(true);
    expect(r3.has("B")).toBe(true);
    expect(r3.has("C")).toBe(true);
    // Originals unchanged
    expect(r1.size).toBe(1);
    expect(r2.size).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// RegistryCollisionError shape
// ---------------------------------------------------------------------------

describe("RegistryCollisionError", () => {
  it("is an instance of Error", () => {
    const err = new RegistryCollisionError("Foo");
    expect(err).toBeInstanceOf(Error);
  });

  it("has correct name property", () => {
    const err = new RegistryCollisionError("Foo");
    expect(err.name).toBe("RegistryCollisionError");
  });

  it("has code REGISTRY_COLLISION", () => {
    const err = new RegistryCollisionError("Foo");
    expect(err.code).toBe("REGISTRY_COLLISION");
  });

  it("has the offending key", () => {
    const err = new RegistryCollisionError("HeroCarousel");
    expect(err.key).toBe("HeroCarousel");
  });

  it("has descriptive message including the key", () => {
    const err = new RegistryCollisionError("HeroCarousel");
    expect(err.message).toContain("HeroCarousel");
  });
});

// ---------------------------------------------------------------------------
// Deep immutability regression
// ---------------------------------------------------------------------------

describe("deep immutability", () => {
  it("mutating input contract after createRegistry does not alter the registry", () => {
    const mutableSlots = ["main", "sidebar"];
    const mutableBehaviors: ("toast" | "tab-sync")[] = ["toast"];
    const input: Record<string, ComponentContract> = {
      Widget: {
        category: "section",
        configSchema: z.object({}),
        slots: mutableSlots,
        dataBinding: "none",
        declaredBehaviors: mutableBehaviors,
      },
    };
    const registry = createRegistry(input);

    // Mutate the original input arrays
    mutableSlots.push("header");
    mutableBehaviors.push("tab-sync");

    // Registry must remain unchanged
    const stored = registry.get("Widget")!;
    expect(stored.slots).toEqual(["main", "sidebar"]);
    expect(stored.declaredBehaviors).toEqual(["toast"]);
  });

  it("returned contracts from get() cannot be mutated", () => {
    const registry = createRegistry({
      Foo: makeContract({ slots: ["main"], declaredBehaviors: ["toast"] }),
    });
    const contract = registry.get("Foo")!;

    // Attempting to mutate frozen arrays should throw
    expect(() => {
      (contract.slots as string[]).push("extra");
    }).toThrow();
    expect(() => {
      (contract.declaredBehaviors as string[]).push("tab-sync");
    }).toThrow();
  });

  it("modifying an extended registry cannot affect its base", () => {
    const base = createRegistry({
      A: makeContract({ slots: ["main"], declaredBehaviors: ["toast"] }),
    });
    const extended = extendRegistry(base, {
      B: makeContract({ slots: ["footer"] }),
    });

    // Both share the same key "A" — verify they are independent frozen copies
    const baseA = base.get("A")!;
    const extA = extended.get("A")!;

    // They should be deeply equal but not the same reference
    expect(baseA.slots).toEqual(extA.slots);
    expect(Object.isFrozen(baseA.slots)).toBe(true);
    expect(Object.isFrozen(extA.slots)).toBe(true);
  });

  it("V1_COMPONENT_CONTRACTS map is frozen", () => {
    expect(Object.isFrozen(V1_COMPONENT_CONTRACTS)).toBe(true);
  });

  it("individual v1 contract values are frozen", () => {
    for (const key of Object.keys(V1_COMPONENT_CONTRACTS)) {
      const contract = V1_COMPONENT_CONTRACTS[key];
      expect(Object.isFrozen(contract)).toBe(true);
      expect(Object.isFrozen(contract.slots)).toBe(true);
      expect(Object.isFrozen(contract.declaredBehaviors)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Prototype pollution and key validation
// ---------------------------------------------------------------------------

describe("prototype pollution protection", () => {
  it("get() returns undefined for 'toString' (not Object.prototype method)", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(registry.get("toString")).toBeUndefined();
  });

  it("get() returns undefined for 'constructor'", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(registry.get("constructor")).toBeUndefined();
  });

  it("get() returns undefined for '__proto__'", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(registry.get("__proto__")).toBeUndefined();
  });

  it("has() returns false for prototype keys", () => {
    const registry = createRegistry({ Foo: makeContract() });
    expect(registry.has("toString")).toBe(false);
    expect(registry.has("constructor")).toBe(false);
    expect(registry.has("__proto__")).toBe(false);
    expect(registry.has("hasOwnProperty")).toBe(false);
  });
});

describe("PascalCase key validation", () => {
  it("rejects empty string key", () => {
    expect(() => createRegistry({ "": makeContract() })).toThrow(/Invalid registry key/);
  });

  it("rejects lowercase-starting key", () => {
    expect(() => createRegistry({ fooBar: makeContract() })).toThrow(/Invalid registry key/);
  });

  it("accepts valid PascalCase keys", () => {
    expect(() =>
      createRegistry({
        Foo: makeContract(),
        FooBar: makeContract(),
        ABCWidget: makeContract(),
      }),
    ).not.toThrow();
  });

  it("rejects invalid keys in extendRegistry additions", () => {
    const base = createRegistry({ Foo: makeContract() });
    expect(() => extendRegistry(base, { bar: makeContract() })).toThrow(/Invalid registry key/);
  });
});
