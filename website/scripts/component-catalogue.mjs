/**
 * Generate the component catalogue from the public registry entry.
 *
 * The input is `V1_COMPONENT_CONTRACTS` from `@botanarede/sdk`; page data never imports contract source files or a
 * second copy of zod. Every build regenerates one page per registry key, so a new contract or a changed
 * `configSchema` changes the site without a docs edit. A schema node the table cannot describe fails the build.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { V1_COMPONENT_CONTRACTS } from "@botanarede/sdk";
import { z } from "zod";

import { kebabKey } from "./playground-fixtures.mjs";

const websiteDirectory = fileURLToPath(new URL("..", import.meta.url));
const outputDirectory = path.join(websiteDirectory, "src/content/docs/components");
const CATEGORY_ORDER = ["section", "connected", "content", "layout", "meta"];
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

class UnsupportedSchemaNode extends Error {}

function unsupported(path, detail) {
  return new UnsupportedSchemaNode(`unsupported schema at ${path}: ${detail}`);
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The table type of one JSON Schema node. Children are validated before this is called. */
function typeOf(node, path) {
  if (node === true) return "unknown";
  if (node === false) return "never";
  if (!isObject(node)) throw unsupported(path, "the schema node is not an object");

  if (Object.hasOwn(node, "const")) return `literal ${JSON.stringify(node.const)}`;

  if (Array.isArray(node.enum)) {
    const values = node.enum.map((value) => JSON.stringify(value)).join(" | ");
    const base = typeof node.type === "string" ? `${node.type} ` : "";
    return `${base}(${values})`;
  }

  if (Array.isArray(node.type)) return node.type.join(" | ");
  if (node.type === "string" || node.type === "number" || node.type === "integer" || node.type === "boolean") {
    return node.type;
  }
  if (node.type === "null") return "null";
  if (node.type === "array") {
    if (node.items === undefined) return "array<unknown>";
    return `array<${typeOf(node.items, `${path}[]`)}>`;
  }
  if (
    node.type === "object" ||
    node.properties !== undefined ||
    node.additionalProperties !== undefined ||
    node.propertyNames !== undefined
  ) {
    const properties = node.properties;
    if (isObject(properties) && Object.keys(properties).length > 0) return "object";
    if (isObject(node.additionalProperties)) {
      return `record<string, ${typeOf(node.additionalProperties, `${path}.*`)}>`;
    }
    return node.additionalProperties === true ? "record<string, unknown>" : "object";
  }
  if (node.type !== undefined) throw unsupported(path, `unsupported type ${JSON.stringify(node.type)}`);
  return "unknown";
}

/** Recursively check that every construct in a JSON Schema node can be described. */
function assertDescribable(node, path) {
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
  if (
    node.type !== undefined &&
    !Array.isArray(node.type) &&
    !PRIMITIVE_TYPES.has(node.type) &&
    node.type !== "object" &&
    node.type !== "array"
  ) {
    throw unsupported(path, `unsupported type ${JSON.stringify(node.type)}`);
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
function throwingZodPath(schema, schemaPath = "configSchema", seen = new Set()) {
  try {
    z.toJSONSchema(schema, { io: "input" });
    return null;
  } catch {
    if (seen.has(schema)) return null;
    seen.add(schema);
  }

  const definition = schema?._zod?.def;
  if (!definition) return schemaPath;

  const children = [];
  if (isObject(definition.shape)) {
    for (const [name, child] of Object.entries(definition.shape)) children.push([child, `${schemaPath}.${name}`]);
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
    if (found) return found;
  }
  return schemaPath;
}

function propsOf(componentKey, configSchema) {
  let jsonSchema;
  try {
    jsonSchema = z.toJSONSchema(configSchema, { io: "input" });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Component ${componentKey}: unsupported schema at ${throwingZodPath(configSchema)}: ${reason}`);
  }

  try {
    assertDescribable(jsonSchema, "configSchema");
    if (jsonSchema.type !== "object" || !isObject(jsonSchema.properties)) {
      throw unsupported("configSchema", "the component config is not an object with properties");
    }
  } catch (error) {
    if (error instanceof UnsupportedSchemaNode) throw new Error(`Component ${componentKey}: ${error.message}`);
    throw error;
  }

  const required = new Set(Array.isArray(jsonSchema.required) ? jsonSchema.required : []);
  const rows = [];

  for (const [name, property] of Object.entries(jsonSchema.properties)) {
    const propertyPath = `configSchema.${name}`;
    rows.push({
      name,
      type: typeOf(property, propertyPath),
      required: required.has(name),
      description: typeof property.description === "string" ? property.description : "",
    });

    // One level of nesting: direct properties of an object prop, and properties of an array's object items.
    const nestedObject = property.type === "object" ? property : property.type === "array" ? property.items : null;
    if (!isObject(nestedObject) || !isObject(nestedObject.properties)) continue;

    const nestedRequired = new Set(Array.isArray(nestedObject.required) ? nestedObject.required : []);
    const prefix = property.type === "array" ? `${name}[]` : name;
    for (const [nestedName, nestedProperty] of Object.entries(nestedObject.properties)) {
      rows.push({
        name: `${prefix}.${nestedName}`,
        type: typeOf(nestedProperty, `${propertyPath}.${nestedName}`),
        required: nestedRequired.has(nestedName),
        description: typeof nestedProperty.description === "string" ? nestedProperty.description : "",
      });
    }
  }

  return rows;
}

/** One catalogue entry per registry key; the sidebar and the generated pages use this same list. */
export function catalogueEntries() {
  return Object.entries(V1_COMPONENT_CONTRACTS).map(([key, contract]) => ({
    key,
    slug: kebabKey(key),
    category: contract.category,
    slots: [...contract.slots],
    dataBinding: contract.dataBinding,
    declaredBehaviors: [...contract.declaredBehaviors],
    interactions: [...(contract.interactions ?? [])],
    motion: [...(contract.motion ?? [])],
    props: propsOf(key, contract.configSchema),
  }));
}

function escapeCell(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
}

function capabilityValue(values) {
  return values.length > 0 ? values.join(", ") : "none";
}

function renderTable(headers, rows) {
  const escapedRows = rows.map((row) => row.map((cell) => escapeCell(cell)));
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...escapedRows.map((row) => row[index].length)),
  );
  const line = (cells) => `| ${cells.map((cell, index) => cell.padEnd(widths[index])).join(" | ")} |`;
  return [line(headers), line(widths.map((width) => "-".repeat(width))), ...escapedRows.map((row) => line(row))].join(
    "\n",
  );
}

function renderIndex(entries) {
  const lines = [
    "---",
    "title: Components",
    "description: Capabilities and configuration props for every registered component, generated from the SDK registry.",
    "---",
    "",
    "The component catalogue is generated from `V1_COMPONENT_CONTRACTS` at build time. Each page lists the",
    "contract's capabilities and configuration props, and links to its playground and the React components",
    "API reference.",
  ];

  const categories = [
    ...CATEGORY_ORDER,
    ...[...new Set(entries.map((entry) => entry.category))]
      .filter((category) => !CATEGORY_ORDER.includes(category))
      .sort(),
  ];

  for (const category of categories) {
    const inCategory = entries.filter((entry) => entry.category === category);
    if (inCategory.length === 0) continue;
    lines.push("", `## ${category}`, "");
    for (const entry of inCategory) lines.push(`- [${entry.key}](/components/${entry.slug}/)`);
  }

  return `${lines.join("\n")}\n`;
}

function renderComponent(entry) {
  const capabilityRows = [
    ["Category", entry.category],
    ["Slots", capabilityValue(entry.slots)],
    ["Data binding", entry.dataBinding],
    ["Declared behaviors", capabilityValue(entry.declaredBehaviors)],
    ["Interactions", capabilityValue(entry.interactions)],
    ["Motion", capabilityValue(entry.motion)],
  ];
  const propRows = entry.props.map((prop) => [
    `\`${prop.name}\``,
    `\`${prop.type}\``,
    prop.required ? "yes" : "no",
    prop.description,
  ]);

  return `---
title: ${entry.key}
description: Capabilities and configuration props for the ${entry.key} component.
---

[All components](/components/) · [Playground](/playground/${entry.slug}/) · [React components API reference](/reference/react-components/)

## Capabilities

${renderTable(["Field", "Value"], capabilityRows)}

## Props

${renderTable(["Prop", "Type", "Required", "Description"], propRows)}
`;
}

export function writeComponentCatalogue(entries = catalogueEntries()) {
  rmSync(outputDirectory, { force: true, recursive: true });
  mkdirSync(outputDirectory, { recursive: true });
  writeFileSync(path.join(outputDirectory, "index.md"), renderIndex(entries));
  for (const entry of entries) {
    writeFileSync(path.join(outputDirectory, `${entry.slug}.md`), renderComponent(entry));
  }
  return entries;
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  try {
    const entries = writeComponentCatalogue();
    console.log(`Component catalogue: ${entries.length} components, ${entries.length + 1} pages`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
