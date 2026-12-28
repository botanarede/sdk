/**
 * Contract tests for the editable-field annotation.
 *
 * Each annotation key is a prop path into its contract's configSchema:
 * `ctaHref`, `image.src`, `links[].href`, `slides[].desktopImage`. Every path
 * must resolve, and an annotation carries only `kind` and `layer`.
 */
import { describe, expect, it } from "vitest";
import {
  FieldAnnotationSchema,
  FieldKindSchema,
  FieldLayerSchema,
  V1_COMPONENT_CONTRACTS,
} from "../../src/registry/index.js";

type ZodDef = {
  readonly type?: string;
  readonly shape?: Record<string, unknown>;
  readonly element?: unknown;
  readonly innerType?: unknown;
  readonly in?: unknown;
  readonly valueType?: unknown;
};

type PathSegment = { readonly key: string } | { readonly items: true };

function defOf(schema: unknown): ZodDef | undefined {
  if (schema === null || typeof schema !== "object") return undefined;
  return (schema as { _zod?: { def?: ZodDef } })._zod?.def;
}

/** Unwrap the wrappers Zod uses around a property schema. */
function unwrap(schema: unknown): unknown {
  let current = schema;
  const seen = new Set<unknown>();
  while (!seen.has(current)) {
    seen.add(current);
    const def = defOf(current);
    if (def?.type === "optional" || def?.type === "nullable" || def?.type === "default" || def?.type === "readonly") {
      current = def.innerType;
      continue;
    }
    if (def?.type === "pipe") {
      current = def.in;
      continue;
    }
    return current;
  }
  return current;
}

/** Every string leaf of a config schema, as an annotation path (`*` is a record key). */
function stringPaths(schema: unknown, path = ""): string[] {
  const current = unwrap(schema);
  const def = defOf(current);
  const child = (name: string) => (path === "" ? name : `${path}.${name}`);
  if (def?.type === "string") return [path];
  if (def?.type === "array") return stringPaths(def.element, `${path}[]`);
  if (def?.type === "record") return stringPaths(def.valueType, child("*"));
  if (def?.type !== "object" || def.shape === undefined) return [];
  return Object.entries(def.shape).flatMap(([name, value]) => stringPaths(value, child(name)));
}

/**
 * Strings that are not texts: ids, keys, values a component compares or parses, data shown as stored (dates, times,
 * platform names) and ignored legacy props. Every other string prop needs an annotation.
 */
const NOT_TEXT: Readonly<Record<string, readonly string[]>> = {
  ContactSection: ["form", "fields[].name", "fields[].label", "fields[].placeholder"],
  ContactSectionConnected: ["form", "fields[].name", "fields[].label", "fields[].placeholder"],
  ContactTabs: ["tabs[].id", "tabs[].sections[].id", "tabs[].sections[].type"],
  ContactTabsAdvanced: ["tabs[].id", "tabs[].sections[].id", "tabs[].sections[].type"],
  DeclaredForm: ["name", "locale"],
  EventGrid: ["items[].id", "items[].date", "items[].time", "columns", "titleColor", "cardTitleColor"],
  HeroCarousel: ["height"],
  // The values are group names; a group rename updates them with its rows.
  ItemShowcase: ["groupOrder[]"],
  AlbumGrid: ["items[].id", "items[].date"],
  MarkdownPage: ["className"],
  MenuList: ["tabs[].value", "items[].group", "tabField", "locale", "currency"],
  RadarSection: ["columns", "items[].id", "items[].slug", "items[].date"],
  SiteFooter: ["social[].platform"],
};

/** Parse `a.b[].c` into property and array-element segments. */
function parsePath(path: string): readonly PathSegment[] | null {
  if (path.length === 0) return null;
  const segments: PathSegment[] = [];
  for (const part of path.split(".")) {
    const match = /^([^[.\]]+)((?:\[\])*)$/.exec(part);
    if (match === null) return null;
    segments.push({ key: match[1]! });
    for (let index = 0; index < match[2]!.length; index += 2) segments.push({ items: true });
  }
  return segments;
}

/** Whether every segment of `path` exists in the Zod config schema. */
function hasConfigPath(configSchema: unknown, path: string): boolean {
  const segments = parsePath(path);
  if (segments === null) return false;

  let current: unknown = configSchema;
  for (const segment of segments) {
    current = unwrap(current);
    const def = defOf(current);
    if (def === undefined) return false;

    if ("key" in segment) {
      // A record takes any key (`*` names them all).
      if (def.type === "record") {
        current = def.valueType;
        continue;
      }
      if (def.type !== "object" || def.shape === undefined || !Object.hasOwn(def.shape, segment.key)) return false;
      current = def.shape[segment.key];
      continue;
    }

    if (def.type !== "array" || def.element === undefined) return false;
    current = def.element;
  }
  return true;
}

describe("editable-field annotations", () => {
  it("annotates only paths that exist in configSchema", () => {
    const failures: string[] = [];
    for (const [key, contract] of Object.entries(V1_COMPONENT_CONTRACTS)) {
      for (const path of Object.keys(contract.fields ?? {})) {
        if (!hasConfigPath(contract.configSchema, path)) failures.push(`${key}: ${path}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("fails a wrong path", () => {
    const contract = V1_COMPONENT_CONTRACTS.TextMedia!;
    expect(hasConfigPath(contract.configSchema, "image.src")).toBe(true);
    expect(hasConfigPath(contract.configSchema, "links[].href")).toBe(true);
    expect(hasConfigPath(contract.configSchema, "image.missing")).toBe(false);
    expect(hasConfigPath(contract.configSchema, "links.href")).toBe(false);
    expect(hasConfigPath(contract.configSchema, "links[].missing")).toBe(false);
  });

  it("annotates every string prop that is not on the non-text list", () => {
    const missing: string[] = [];
    for (const [key, contract] of Object.entries(V1_COMPONENT_CONTRACTS)) {
      const known = new Set([...Object.keys(contract.fields ?? {}), ...(NOT_TEXT[key] ?? [])]);
      for (const path of stringPaths(contract.configSchema)) {
        if (!known.has(path)) missing.push(`${key}: ${path}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("carries only a known kind and layer", () => {
    for (const contract of Object.values(V1_COMPONENT_CONTRACTS)) {
      for (const annotation of Object.values(contract.fields ?? {})) {
        expect(Object.keys(annotation).sort()).toEqual(["kind", "layer"]);
        expect(FieldAnnotationSchema.safeParse(annotation).success).toBe(true);
        expect(FieldKindSchema.safeParse(annotation.kind).success).toBe(true);
        expect(FieldLayerSchema.safeParse(annotation.layer).success).toBe(true);
      }
    }
  });

  it("covers links, contact links, images and behaviour parameters", () => {
    const annotations = Object.values(V1_COMPONENT_CONTRACTS).flatMap((contract) =>
      Object.values(contract.fields ?? {}),
    );
    expect(annotations.some((annotation) => annotation.kind === "link")).toBe(true);
    expect(annotations.some((annotation) => annotation.kind === "contact-link")).toBe(true);
    expect(annotations.some((annotation) => annotation.kind === "image")).toBe(true);
    expect(annotations.some((annotation) => annotation.layer === "behaviour")).toBe(true);
  });
});
