/**
 * Integration tests for token resolution within page resolution.
 *
 * Verifies that resolveToken is called for $-prefixed prop values when tokenContext
 * is provided, and TOKEN_NOT_FOUND diagnostics are emitted for missing tokens.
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
  Hero: makeContract({ declaredBehaviors: ["route-navigate"] }),
});

describe("resolve with tokenContext", () => {
  it("resolves $-prefixed prop values from tokenContext", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Hero", props: { title: "$site.name", count: 42 } }],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry, {
      tokenContext: { site: { name: "My Site" } },
    });

    expect(plan.slots[0].instances[0].props.title).toBe("My Site");
    expect(plan.slots[0].instances[0].props.count).toBe(42); // non-string unchanged
    expect(plan.diagnostics).toHaveLength(0);
  });

  it("emits TOKEN_NOT_FOUND diagnostic for unresolvable token", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Hero", props: { title: "$missing.key" } }],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry, {
      tokenContext: { other: "value" },
    });

    // Prop keeps original value
    expect(plan.slots[0].instances[0].props.title).toBe("$missing.key");
    // Diagnostic emitted
    expect(plan.diagnostics.some((d) => d.code === "TOKEN_NOT_FOUND")).toBe(true);
    expect(plan.diagnostics.find((d) => d.code === "TOKEN_NOT_FOUND")!.path).toContain("sections[0]");
  });

  it("does not resolve tokens when tokenContext is not provided", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Hero", props: { title: "$site.name" } }],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry);

    // Without tokenContext, $-prefixed strings pass through unchanged
    expect(plan.slots[0].instances[0].props.title).toBe("$site.name");
    expect(plan.diagnostics).toHaveLength(0);
  });

  it("resolves multiple token props in the same section", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [
            {
              id: "s1",
              type: "Hero",
              props: { title: "$meta.title", subtitle: "$meta.subtitle", static: "plain" },
            },
          ],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry, {
      tokenContext: { meta: { title: "Hello", subtitle: "World" } },
    });

    expect(plan.slots[0].instances[0].props.title).toBe("Hello");
    expect(plan.slots[0].instances[0].props.subtitle).toBe("World");
    expect(plan.slots[0].instances[0].props.static).toBe("plain");
  });

  it("resolves nested token paths", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [{ id: "s1", type: "Hero", props: { ver: "$config.metadata.version" } }],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry, {
      tokenContext: { config: { metadata: { version: "2.0.0" } } },
    });

    expect(plan.slots[0].instances[0].props.ver).toBe("2.0.0");
  });

  it("handles mix of found and not-found tokens", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [
            {
              id: "s1",
              type: "Hero",
              props: { good: "$site.name", bad: "$site.missing" },
            },
          ],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry, {
      tokenContext: { site: { name: "OK" } },
    });

    expect(plan.slots[0].instances[0].props.good).toBe("OK");
    expect(plan.slots[0].instances[0].props.bad).toBe("$site.missing");
    expect(plan.diagnostics).toHaveLength(1);
    expect(plan.diagnostics[0].code).toBe("TOKEN_NOT_FOUND");
  });

  it("only resolves top-level string props (not nested)", () => {
    const config = makeConfig({
      pages: [
        {
          id: "p1",
          title: "P1",
          route: "/p1",
          sections: [
            {
              id: "s1",
              type: "Hero",
              props: { nested: { inner: "$site.name" }, top: "$site.name" },
            },
          ],
        },
      ],
    });

    const plan = resolve(config, "/p1", registry, {
      tokenContext: { site: { name: "Resolved" } },
    });

    // Top-level resolved
    expect(plan.slots[0].instances[0].props.top).toBe("Resolved");
    // Nested NOT resolved (only top-level string props)
    expect((plan.slots[0].instances[0].props.nested as Record<string, unknown>).inner).toBe("$site.name");
  });
});
