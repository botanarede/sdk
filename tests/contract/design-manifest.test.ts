/**
 * Contract tests for the serialisable design manifest.
 *
 * The V1 golden is the reviewable shape of the public manifest. A contract
 * change (for example a removed prop) fails here until the golden is
 * regenerated in the same change.
 */
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import sdkPackage from "../../package.json";
import { checkPreviews, previewSources } from "../../storybook/scripts/preview-sources.mjs";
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
    expect(manifest.theme.tokenNames).toEqual([...SURFACE_COLOR_KEYS, "fontHeading", "fontBody"]);
  });
});

describe("workshop previews stay in sync with the manifest", () => {
  const directory = fileURLToPath(new URL("../../website/fixtures", import.meta.url));
  const fixtures = Object.fromEntries(
    readdirSync(directory).map((file) => [
      file.replace(/\.json$/, ""),
      JSON.parse(readFileSync(`${directory}/${file}`, "utf8")) as Record<string, unknown>,
    ]),
  );
  const manifest = describeRegistry();
  const { previews, problems } = previewSources(manifest, fixtures);

  it("has one preview per registry key, with every prop in argTypes", () => {
    expect(problems).toEqual([]);
    expect(checkPreviews(manifest, previews)).toEqual([]);
    expect(previews.map((preview) => preview.key)).toEqual(Object.keys(manifest.components));
  });

  it("fails on a registry key without a preview or fixture", () => {
    expect(checkPreviews(manifest, previews.slice(1))).toEqual([`${previews[0]!.key}: no preview`]);
    const { [previews[0]!.slug]: _removed, ...rest } = fixtures;
    expect(previewSources(manifest, rest).problems).toEqual([
      `${previews[0]!.key}: no fixture ${previews[0]!.slug}.json`,
    ]);
  });

  it("fails on a preview or fixture that names an unknown key", () => {
    const extra = { ...previews[0]!, key: "Unknown" };
    expect(checkPreviews(manifest, [...previews, extra])).toEqual(["Unknown: preview names an unknown component"]);
    expect(previewSources(manifest, { ...fixtures, unknown: {} }).problems).toEqual([
      "unknown.json: no registry component",
    ]);
  });

  it("fails on a prop missing from argTypes", () => {
    const [first, ...others] = previews;
    const [prop, ...props] = Object.keys(first!.argTypes);
    const argTypes = Object.fromEntries(props.map((name) => [name, first!.argTypes[name]!]));
    expect(checkPreviews(manifest, [{ ...first!, argTypes }, ...others])).toEqual([
      `${first!.key}.${prop}: not in argTypes`,
    ]);
  });
});

describe("design manifest public surface", () => {
  it("is exported by the root entry", async () => {
    const root = await import("../../src/core/index.js");
    expect(root.describeRegistry).toBe(describeRegistry);
    expect(root.describeRegistry().components.HeroCarousel).toBeDefined();
  });
});
