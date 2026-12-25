/**
 * Registry config schemas must be serializable: no Zod escape hatches (`z.any`, `z.custom`,
 * `z.instanceof`, `z.function`) may appear anywhere inside a component's `configSchema`, and a
 * tab definition's unknown keys are validation findings. Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { V1_COMPONENT_CONTRACTS, createRegistry, validate } from "../../src/core/index.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

const FRAMEWORK_TYPES = new Set(["any", "custom", "function"]);

type ZodDef = {
  type?: string;
  shape?: Record<string, unknown>;
  element?: unknown;
  innerType?: unknown;
  options?: unknown[];
  left?: unknown;
  right?: unknown;
  valueType?: unknown;
  items?: unknown[];
  getter?: () => unknown;
  in?: unknown;
  out?: unknown;
};

function findFrameworkValues(schema: unknown, path = "", seen = new Set<unknown>()): string[] {
  if (schema === null || typeof schema !== "object" || seen.has(schema)) return [];
  seen.add(schema);

  const def = (schema as { _zod?: { def?: ZodDef } })._zod?.def;
  if (!def) return [];
  if (def.type !== undefined && FRAMEWORK_TYPES.has(def.type)) return [path];

  const found: string[] = [];
  const walk = (child: unknown, segment: string): void => {
    found.push(...findFrameworkValues(child, path ? `${path}.${segment}` : segment, seen));
  };

  switch (def.type) {
    case "object":
      for (const [key, value] of Object.entries(def.shape ?? {})) walk(value, key);
      break;
    case "array":
      walk(def.element, "[]");
      break;
    case "optional":
    case "nullable":
    case "default":
    case "readonly":
      walk(def.innerType, "inner");
      break;
    case "union":
      (def.options ?? []).forEach((option, index) => walk(option, `|${index}`));
      break;
    case "intersection":
      walk(def.left, "left");
      walk(def.right, "right");
      break;
    case "record":
      walk(def.valueType, "value");
      break;
    case "tuple":
      (def.items ?? []).forEach((item, index) => walk(item, `[${index}]`));
      break;
    case "lazy":
      walk(def.getter?.(), "lazy");
      break;
    case "pipe":
      walk(def.in, "in");
      walk(def.out, "out");
      break;
    default:
      break;
  }
  return found;
}

describe("serializable component config", () => {
  it("has no framework values in any registry configSchema", () => {
    const failures: string[] = [];
    for (const [key, contract] of Object.entries(V1_COMPONENT_CONTRACTS)) {
      const paths = findFrameworkValues(contract.configSchema);
      if (paths.length > 0) failures.push(`${key}: ${paths.join(", ")}`);
    }
    expect(failures).toEqual([]);
  });

  it("detects the framework values it forbids", () => {
    expect(findFrameworkValues(z.object({ a: z.array(z.object({ b: z.any() })) }))).not.toEqual([]);
    expect(findFrameworkValues(z.custom())).not.toEqual([]);
    expect(findFrameworkValues(z.instanceof(Date))).not.toEqual([]);
  });

  it("reports a tab content key as INVALID_PROPS", () => {
    const document = JSON.parse(readFileSync(`${ROOT}/tests/fixtures/render/tenant-a.json`, "utf8")) as {
      tenant: { pages: { sections: { type: string; props?: { tabs?: Record<string, unknown>[] } }[] }[] };
    };
    const doc = structuredClone(document.tenant);

    let tabs: Record<string, unknown>[] | undefined;
    for (const page of doc.pages) {
      for (const section of page.sections) {
        if (section.type === "ContactTabs") {
          tabs = section.props?.tabs;
          break;
        }
      }
      if (tabs) break;
    }
    expect(tabs).toBeDefined();
    tabs![0]!.content = "text";

    const result = validate(doc, { registry: createRegistry(V1_COMPONENT_CONTRACTS) });
    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.code === "INVALID_PROPS" && error.message.includes("content"))).toBe(
      true,
    );
  });
});
