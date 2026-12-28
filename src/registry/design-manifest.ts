/**
 * Design manifest — the serialisable description of the component registry.
 *
 * The manifest is data, not a second registry: it carries each component's
 * category, slots, binding kind, capability manifest and configuration props
 * as JSON Schema, plus the theme contract. It exists for tooling that must
 * read the registry without importing Zod schemas (docs, design tools).
 */
import { z } from "zod";

import sdkPackage from "../../package.json";
import {
  THEME_FIELD_CLASSES,
  THEME_TOKEN_NAMES,
  type ThemeField,
  type ThemeFieldClass,
} from "../schema/site-document.js";
import type {
  BehaviorType,
  ComponentCategory,
  DataBindingSupport,
  FieldAnnotation,
  InteractionType,
  MotionType,
} from "./component-contract.js";
import type { ComponentRegistry, ContractMap } from "./component-registry.js";
import { createRegistry } from "./component-registry.js";
import { SITE_TEXT_FIELDS } from "./site-fields.js";
import { V1_COMPONENT_CONTRACTS } from "./v1-contracts.js";

/** A JSON Schema document. The registry's configuration schemas are objects. */
export type JsonSchema = boolean | { readonly [keyword: string]: unknown };

/** The behaviours, interactions and motion a component declares. */
export interface ComponentCapabilityManifest {
  readonly behaviors: readonly BehaviorType[];
  readonly interactions: readonly InteractionType[];
  readonly motion: readonly MotionType[];
}

/** One component's serialisable contract. */
export interface ComponentDesignManifest {
  readonly category: ComponentCategory;
  readonly slots: readonly string[];
  readonly dataBinding: DataBindingSupport;
  readonly capabilities: ComponentCapabilityManifest;
  /** Input JSON Schema for the component's configuration props. */
  readonly props: JsonSchema;
  /** Editable-field annotation by prop path; absent contract fields read as `{}`. */
  readonly fields: Readonly<Record<string, FieldAnnotation>>;
}

/** The theme contract: every field's release class and the closed token names. */
export interface ThemeDesignManifest {
  readonly fields: Readonly<Record<ThemeField, ThemeFieldClass>>;
  readonly tokenNames: readonly (typeof THEME_TOKEN_NAMES)[number][];
}

/** The design manifest of a component registry. */
export interface RegistryDesignManifest {
  /** The SDK version this manifest describes. */
  readonly version: string;
  readonly components: Readonly<Record<string, ComponentDesignManifest>>;
  readonly theme: ThemeDesignManifest;
  /** Text annotations of the site document by document path, beside the section props the components describe. */
  readonly site: { readonly fields: Readonly<Record<string, FieldAnnotation>> };
}

class UnsupportedSchemaNode extends Error {}

const PRIMITIVE_TYPES = new Set(["string", "number", "integer", "boolean", "null"]);

/** Keywords that describe a schema but do not change how a props table can present it. */
const ANNOTATION_KEYWORDS = new Set([
  "$schema",
  "$id",
  "title",
  "default",
  "examples",
  "deprecated",
  "readOnly",
  "writeOnly",
  "format",
  "minLength",
  "maxLength",
  "pattern",
  "contentEncoding",
  "contentMediaType",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minItems",
  "maxItems",
  "uniqueItems",
]);

const STRUCTURAL_KEYWORDS = new Set([
  "type",
  "enum",
  "const",
  "properties",
  "required",
  "additionalProperties",
  "propertyNames",
  "items",
  "description",
]);

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function unsupported(path: string, detail: string): UnsupportedSchemaNode {
  return new UnsupportedSchemaNode(`unsupported schema at ${path}: ${detail}`);
}

/** Recursively check that every construct in a JSON Schema node can be described. */
function assertDescribable(node: unknown, path: string): void {
  if (node === true || node === false) return;
  if (!isObject(node)) throw unsupported(path, "the schema node is not an object");

  for (const keyword of Object.keys(node)) {
    if (!ANNOTATION_KEYWORDS.has(keyword) && !STRUCTURAL_KEYWORDS.has(keyword)) {
      throw unsupported(path, `unsupported keyword ${JSON.stringify(keyword)}`);
    }
  }

  if (Array.isArray(node.type) && node.type.some((type) => !PRIMITIVE_TYPES.has(type))) {
    throw unsupported(path, `unsupported type union ${JSON.stringify(node.type)}`);
  }
  if (node.type !== undefined && !Array.isArray(node.type)) {
    if (
      typeof node.type !== "string" ||
      (!PRIMITIVE_TYPES.has(node.type) && node.type !== "object" && node.type !== "array")
    ) {
      throw unsupported(path, `unsupported type ${JSON.stringify(node.type)}`);
    }
  }

  if (node.properties !== undefined && !isObject(node.properties)) {
    throw unsupported(path, "properties is not an object");
  }
  if (
    node.required !== undefined &&
    (!Array.isArray(node.required) || node.required.some((name) => typeof name !== "string"))
  ) {
    throw unsupported(path, "required is not a string array");
  }
  if (node.enum !== undefined && !Array.isArray(node.enum)) throw unsupported(path, "enum is not an array");

  if (isObject(node.properties)) {
    for (const [name, child] of Object.entries(node.properties)) {
      assertDescribable(child, `${path}.${name}`);
    }
  }

  if (node.type === "array" || node.items !== undefined) {
    if (Array.isArray(node.items)) throw unsupported(`${path}[]`, "tuple items are not supported");
    if (node.items !== undefined) assertDescribable(node.items, `${path}[]`);
  }

  if (node.additionalProperties !== undefined && typeof node.additionalProperties !== "boolean") {
    assertDescribable(node.additionalProperties, `${path}.*`);
  }
  if (node.propertyNames !== undefined) assertDescribable(node.propertyNames, `${path}.*`);
}

/**
 * Find a useful path when Zod itself refuses to convert a schema (for example `z.date()`). The public conversion
 * error names the type but not the property, so walk the Zod definition until a child also fails conversion.
 */
function throwingZodPath(schema: unknown, schemaPath = "configSchema", seen = new Set<unknown>()): string | null {
  try {
    z.toJSONSchema(schema as z.ZodType, { io: "input" });
    return null;
  } catch {
    if (seen.has(schema)) return null;
    seen.add(schema);
  }

  const definition = (schema as { _zod?: { def?: Record<string, unknown> } })?._zod?.def;
  if (!definition) return schemaPath;

  const children: [unknown, string][] = [];
  if (isObject(definition.shape)) {
    for (const [name, child] of Object.entries(definition.shape)) {
      children.push([child, `${schemaPath}.${name}`]);
    }
  }
  if (definition.element) children.push([definition.element, `${schemaPath}[]`]);
  if (definition.innerType) children.push([definition.innerType, schemaPath]);
  if (definition.valueType) children.push([definition.valueType, `${schemaPath}.*`]);
  if (definition.keyType) children.push([definition.keyType, `${schemaPath}.<key>`]);
  if (definition.in) children.push([definition.in, schemaPath]);
  if (definition.out) children.push([definition.out, schemaPath]);
  if (Array.isArray(definition.options)) {
    definition.options.forEach((option, index) => children.push([option, `${schemaPath}|${index}`]));
  }

  for (const [child, childPath] of children) {
    const found = throwingZodPath(child, childPath, seen);
    if (found !== null) return found;
  }
  return schemaPath;
}

/** Convert one component's Zod config schema to the JSON Schema carried by the manifest. */
function propsOf(componentKey: string, configSchema: z.ZodType): JsonSchema {
  let jsonSchema: unknown;
  try {
    jsonSchema = z.toJSONSchema(configSchema, { io: "input" });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Component ${componentKey}: unsupported schema at ${throwingZodPath(configSchema)}: ${reason}`, {
      cause: error,
    });
  }

  try {
    assertDescribable(jsonSchema, "configSchema");
    if (!isObject(jsonSchema) || jsonSchema.type !== "object" || !isObject(jsonSchema.properties)) {
      throw unsupported("configSchema", "the component config is not an object with properties");
    }
  } catch (error) {
    if (error instanceof UnsupportedSchemaNode) {
      throw new Error(`Component ${componentKey}: ${error.message}`, { cause: error });
    }
    throw error;
  }

  return jsonSchema as JsonSchema;
}

function deepFreezeJson(value: unknown): void {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) return;
  for (const child of Object.values(value)) deepFreezeJson(child);
  Object.freeze(value);
}

function isRegistry(value: ComponentRegistry | ContractMap): value is ComponentRegistry {
  return typeof (value as ComponentRegistry).keys === "function";
}

/**
 * Describe a registry (or a contract map) as a serialisable design manifest.
 *
 * The default is the V1 registry. `version` is the SDK package version, so a
 * manifest always names the contract version that produced it.
 */
export function describeRegistry(
  registryOrContracts: ComponentRegistry | ContractMap = createRegistry(V1_COMPONENT_CONTRACTS),
): RegistryDesignManifest {
  const registry = isRegistry(registryOrContracts) ? registryOrContracts : createRegistry(registryOrContracts);
  const components: Record<string, ComponentDesignManifest> = {};
  for (const key of registry.keys()) {
    const contract = registry.get(key)!;
    const props = propsOf(key, contract.configSchema);
    deepFreezeJson(props);
    const fields: Record<string, FieldAnnotation> = {};
    for (const [path, annotation] of Object.entries(contract.fields ?? {})) {
      fields[path] = Object.freeze({ ...annotation });
    }
    components[key] = Object.freeze({
      category: contract.category,
      slots: Object.freeze([...contract.slots]),
      dataBinding: contract.dataBinding,
      capabilities: Object.freeze({
        behaviors: Object.freeze([...contract.declaredBehaviors]),
        interactions: Object.freeze([...(contract.interactions ?? [])]),
        motion: Object.freeze([...(contract.motion ?? [])]),
      }),
      props,
      fields: Object.freeze(fields),
    });
  }

  return Object.freeze({
    version: sdkPackage.version,
    components: Object.freeze(components),
    theme: Object.freeze({
      fields: Object.freeze({ ...THEME_FIELD_CLASSES }),
      tokenNames: Object.freeze([...THEME_TOKEN_NAMES]),
    }),
    site: Object.freeze({ fields: SITE_TEXT_FIELDS }),
  });
}
