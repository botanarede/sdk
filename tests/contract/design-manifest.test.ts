/**
 * Contract tests for the serialisable design manifest.
 *
 * The V1 golden is the reviewable shape of the public manifest. A contract
 * change (for example a removed prop) fails here until the golden is
 * regenerated in the same change.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import sdkPackage from "../../package.json";
import { SURFACE_COLOR_KEYS, THEME_FIELD_CLASSES } from "../../src/schema/site-document.js";
import { createRegistry, describeRegistry, V1_COMPONENT_CONTRACTS } from "../../src/registry/index.js";

const GOLDEN = fileURLToPath(new URL("../fixtures/design-manifest.json", import.meta.url));

function v1Manifest() {
  return describeRegistry(createRegistry(V1_COMPONENT_CONTRACTS));
}

describe("design manifest", () => {
  it("describes the V1 registry as the committed golden", () => {
    const golden = JSON.parse(readFileSync(GOLDEN, "utf8")) as unknown;
    expect(v1Manifest()).toEqual(golden);
    expect(describeRegistry(V1_COMPONENT_CONTRACTS)).toEqual(golden);
    expect(describeRegistry()).toEqual(golden);
  });

  it("carries the SDK package version", () => {
    expect(v1Manifest().version).toBe(sdkPackage.version);
  });

  it("describes every V1 component once, with object props as JSON Schema", () => {
    const manifest = v1Manifest();
    expect(Object.keys(manifest.components).sort()).toEqual(Object.keys(V1_COMPONENT_CONTRACTS).sort());
    for (const [key, component] of Object.entries(manifest.components)) {
      expect(component.category, key).toBe(V1_COMPONENT_CONTRACTS[key]!.category);
      expect(component.slots, key).toEqual([...V1_COMPONENT_CONTRACTS[key]!.slots]);
      expect(component.dataBinding, key).toBe(V1_COMPONENT_CONTRACTS[key]!.dataBinding);
      expect(component.props, key).toMatchObject({ type: "object" });
      expect(typeof component.props).toBe("object");
      expect(component.props).toHaveProperty("properties");
    }
  });

  it("carries interactions and motion in each component capability manifest", () => {
    const manifest = v1Manifest();
    for (const [key, contract] of Object.entries(V1_COMPONENT_CONTRACTS)) {
      expect(manifest.components[key]!.capabilities.interactions).toEqual([...(contract.interactions ?? [])]);
      expect(manifest.components[key]!.capabilities.motion).toEqual([...(contract.motion ?? [])]);
      expect(manifest.components[key]!.capabilities.behaviors).toEqual([...contract.declaredBehaviors]);
    }
  });

  it("carries editable-field annotations by prop path", () => {
    const manifest = v1Manifest();
    for (const [key, contract] of Object.entries(V1_COMPONENT_CONTRACTS)) {
      expect(manifest.components[key]!.fields).toEqual({ ...(contract.fields ?? {}) });
      expect(Object.isFrozen(manifest.components[key]!.fields)).toBe(true);
      for (const annotation of Object.values(manifest.components[key]!.fields)) {
        expect(Object.isFrozen(annotation)).toBe(true);
      }
    }
  });

  it("includes every theme field with its class and the closed token-name list", () => {
    const manifest = v1Manifest();
    expect(Object.keys(manifest.theme.fields).sort()).toEqual(Object.keys(THEME_FIELD_CLASSES).sort());
    for (const field of Object.keys(THEME_FIELD_CLASSES) as (keyof typeof THEME_FIELD_CLASSES)[]) {
      expect(manifest.theme.fields[field]).toBe(THEME_FIELD_CLASSES[field]);
    }
    expect(manifest.theme.tokenNames).toEqual([...SURFACE_COLOR_KEYS]);
  });
});

describe("design manifest public surface", () => {
  it("is exported by the root entry", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.describeRegistry).toBe(describeRegistry);
    expect(root.describeRegistry().components.HeroCarousel).toBeDefined();
  });
});
