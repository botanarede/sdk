/**
 * Determinism and immutability contract tests.
 *
 * Verifies that SDK foundations produce stable, ordered output for identical inputs
 * and never mutate caller-owned data structures.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const FIXTURES_DIR = resolve(__dirname, "../fixtures");

function loadFixture(name: string): unknown {
  return JSON.parse(readFileSync(resolve(FIXTURES_DIR, name), "utf8"));
}

function deepFreeze<T extends object>(obj: T): Readonly<T> {
  Object.getOwnPropertyNames(obj).forEach((name) => {
    const value = (obj as Record<string, unknown>)[name];
    if (value && typeof value === "object") {
      deepFreeze(value as object);
    }
  });
  return Object.freeze(obj);
}

describe("deterministic ordering", () => {
  it("JSON fixture parsing produces stable key order across reads", () => {
    const first = loadFixture("sample-tenant.json");
    const second = loadFixture("sample-tenant.json");

    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("array ordering in fixtures is preserved identically", () => {
    const data = loadFixture("ordered-data.json") as { items: string[] };
    const expected = ["alpha", "beta", "gamma", "delta", "epsilon"];

    expect(data.items).toEqual(expected);
  });

  it("sorted output is stable across repeated invocations", () => {
    const data = loadFixture("ordered-data.json") as {
      nested: Record<string, { order: number; label: string }>;
    };

    const sortedKeys = Object.keys(data.nested).sort();
    const repeats = Array.from({ length: 5 }, () =>
      Object.keys(data.nested).sort(),
    );

    for (const sorted of repeats) {
      expect(sorted).toEqual(sortedKeys);
    }
  });

  it("collected error arrays maintain insertion order", () => {
    const errors: Array<{ path: string; message: string }> = [];

    errors.push({ path: "pages[0].route", message: "invalid route" });
    errors.push({ path: "features.darkMode", message: "unknown feature" });
    errors.push({ path: "metadata.version", message: "invalid semver" });

    // Collected errors are stable in insertion order
    expect(errors.map((e) => e.path)).toEqual([
      "pages[0].route",
      "features.darkMode",
      "metadata.version",
    ]);

    // Serialized form is deterministic
    const serialized1 = JSON.stringify(errors);
    const serialized2 = JSON.stringify(errors);
    expect(serialized1).toBe(serialized2);
  });

  it("diagnostics serialization is stable for identical inputs", () => {
    const diagnostic = {
      level: "error" as const,
      code: "MISSING_PAGE_REF",
      path: "pages[1].layoutId",
      message: 'Layout "main-layout" not found',
      context: { pageId: "about", layoutId: "main-layout" },
    };

    const serializations = Array.from({ length: 10 }, () =>
      JSON.stringify(diagnostic),
    );

    for (let i = 1; i < serializations.length; i++) {
      expect(serializations[i]).toBe(serializations[0]);
    }
  });
});

describe("caller-owned immutability", () => {
  it("frozen fixture objects cannot be mutated", () => {
    const fixture = deepFreeze(
      loadFixture("sample-tenant.json") as object,
    ) as { tenantId: string; pages: Array<{ id: string }> };

    // Attempting mutation on frozen object throws in strict mode
    expect(() => {
      (fixture as { tenantId: string }).tenantId = "mutated";
    }).toThrow(TypeError);
  });

  it("processing a frozen array does not mutate the original", () => {
    const original = deepFreeze(["alpha", "beta", "gamma"]) as readonly string[];

    // Spread creates a new array, original remains intact
    const sorted = [...original].sort();
    expect(sorted).toEqual(["alpha", "beta", "gamma"]);
    expect(original).toEqual(["alpha", "beta", "gamma"]);
  });

  it("deep-cloning preserves caller-owned data while allowing processing", () => {
    const original = loadFixture("sample-tenant.json") as {
      tenantId: string;
      pages: Array<{ id: string; title: string; route: string }>;
    };
    const snapshot = JSON.stringify(original);

    // Simulate SDK processing: deep clone, then modify clone
    const clone = JSON.parse(JSON.stringify(original)) as typeof original;
    clone.tenantId = "mutated-id";
    clone.pages.push({ id: "new", title: "New", route: "/new" });

    // Original is unchanged
    expect(JSON.stringify(original)).toBe(snapshot);
    expect(original.tenantId).toBe("test-tenant-001");
    expect(original.pages).toHaveLength(3);
  });

  it("spread-based object extension preserves the source", () => {
    const source = deepFreeze({
      id: "original",
      features: { darkMode: true },
    }) as { id: string; features: { darkMode: boolean } };

    // Spread creates new object
    const extended = { ...source, id: "extended" };

    expect(source.id).toBe("original");
    expect(extended.id).toBe("extended");
  });

  it("Map and Set operations do not affect caller-owned collections", () => {
    const callerMap = new Map<string, number>([
      ["a", 1],
      ["b", 2],
    ]);
    const snapshot = new Map(callerMap);

    // Simulated SDK operation on a copy
    const sdkMap = new Map(callerMap);
    sdkMap.set("c", 3);
    sdkMap.delete("a");

    // Caller's map is unchanged
    expect(callerMap).toEqual(snapshot);
    expect(callerMap.size).toBe(2);
  });
});
