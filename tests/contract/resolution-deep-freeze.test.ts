/**
 * Regression tests for deep immutability of resolution plans.
 */
import { describe, it, expect } from "vitest";
import { resolve } from "../../src/resolution/resolve.js";
import { createRegistry } from "../../src/registry/component-registry.js";
import type { ComponentContract } from "../../src/registry/component-contract.js";
import type { TenantConfiguration } from "../../src/schema/tenant-config.js";
import { z } from "zod";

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
    name: "Test",
    features: {},
    pages: [],
    layouts: [],
    metadata: { version: "1.0.0", createdAt: "2026-01-01T00:00:00.000Z" },
    ...overrides,
  } as TenantConfiguration;
}

const registry = createRegistry({
  Hero: makeContract({ declaredBehaviors: ["route-navigate", "toast"] }),
  Grid: makeContract({ dataBinding: "collection" }),
});

describe("resolution deep immutability", () => {
  it("nested props cannot be mutated through the plan", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Hero", props: { nested: { deep: "value" } } }],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry);
    const props = plan.slots[0].instances[0].props;

    expect(Object.isFrozen(props)).toBe(true);
    expect(() => {
      (props as Record<string, unknown>)["nested"] = "mutated";
    }).toThrow();
    expect(() => {
      (props.nested as Record<string, unknown>)["deep"] = "mutated";
    }).toThrow();
  });

  it("mutating plan props does not affect the original config", () => {
    const nestedObj = { items: [1, 2, 3], meta: { count: 3 } };
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Hero", props: { data: nestedObj } }],
        },
      ],
    });

    const configSnapshot = JSON.parse(JSON.stringify(config));
    resolve(config, "/p1", registry);
    expect(config).toEqual(configSnapshot);
  });

  it("binding with query is deeply frozen", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [
            {
              id: "s1",
              type: "Grid",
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
    const binding = plan.slots[0].instances[0].binding!;

    expect(Object.isFrozen(binding)).toBe(true);
    expect(Object.isFrozen(binding.query)).toBe(true);
    expect(() => {
      (binding as Record<string, unknown>)["path"] = "hacked";
    }).toThrow();
    expect(() => {
      (binding.query as Record<string, unknown>)["limit"] = 999;
    }).toThrow();
  });

  it("binding mutation does not affect original config", () => {
    const binding = {
      type: "collection" as const,
      path: "events",
      publicRead: true,
      query: { limit: 5, orderBy: "date", orderDirection: "desc" as const },
    };
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Grid", binding }],
        },
      ],
    });

    resolve(config, "/p1", registry);

    // Original binding should be unchanged
    expect(binding.query!.limit).toBe(5);
    expect(binding.path).toBe("events");
  });

  it("declaredBehaviors array is frozen even when empty", () => {
    const emptyBehaviorRegistry = createRegistry({
      Widget: makeContract({ declaredBehaviors: [] }),
    });
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Widget" }],
        },
      ],
    });

    const plan = resolve(config, "/p1", emptyBehaviorRegistry);
    const behaviors = plan.slots[0].instances[0].declaredBehaviors;

    expect(Object.isFrozen(behaviors)).toBe(true);
    expect(() => {
      (behaviors as string[]).push("hacked");
    }).toThrow();
  });

  it("declaredBehaviors from registry is an independent frozen copy", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Hero" }],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry);
    const behaviors = plan.slots[0].instances[0].declaredBehaviors;

    expect(behaviors).toEqual(["route-navigate", "toast"]);
    expect(Object.isFrozen(behaviors)).toBe(true);
  });
});
