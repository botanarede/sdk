/**
 * Generate the component catalogue from the public design manifest.
 *
 * The input is `describeRegistry()` from `@botanarede/sdk`; page data never imports contract source files or a
 * second copy of zod. Every build regenerates one page per registry key, so a new contract or a changed
 * `configSchema` changes the site without a docs edit. A schema node the table cannot describe fails the build.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describeRegistry } from "@botanarede/sdk";

import { kebabKey } from "./playground-fixtures.mjs";

const websiteDirectory = fileURLToPath(new URL("..", import.meta.url));
const outputDirectory = path.join(websiteDirectory, "src/content/docs/components");
const CATEGORY_ORDER = ["section", "connected", "content", "layout", "meta"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The table type of one JSON Schema node. `describeRegistry()` validates the schema before this is called. */
function typeOf(node) {
  if (node === true) return "unknown";
  if (node === false) return "never";
  if (!isObject(node)) return "unknown";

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
    return `array<${typeOf(node.items)}>`;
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
      return `record<string, ${typeOf(node.additionalProperties)}>`;
    }
    return node.additionalProperties === true ? "record<string, unknown>" : "object";
  }
  return "unknown";
}

/** The props table rows for one component's JSON Schema. */
function propRowsOf(componentKey, schema) {
  if (!isObject(schema) || !isObject(schema.properties)) {
    throw new Error(`Component ${componentKey}: manifest props are not an object schema`);
  }

  const required = new Set(Array.isArray(schema.required) ? schema.required : []);
  const rows = [];

  for (const [name, property] of Object.entries(schema.properties)) {
    rows.push({
      name,
      type: typeOf(property),
      required: required.has(name),
      description: isObject(property) && typeof property.description === "string" ? property.description : "",
    });

    // One level of nesting: direct properties of an object prop, and properties of an array's object items.
    const nestedObject =
      isObject(property) && property.type === "object"
        ? property
        : isObject(property) && property.type === "array"
          ? property.items
          : null;
    if (!isObject(nestedObject) || !isObject(nestedObject.properties)) continue;

    const nestedRequired = new Set(Array.isArray(nestedObject.required) ? nestedObject.required : []);
    const prefix = property.type === "array" ? `${name}[]` : name;
    for (const [nestedName, nestedProperty] of Object.entries(nestedObject.properties)) {
      rows.push({
        name: `${prefix}.${nestedName}`,
        type: typeOf(nestedProperty),
        required: nestedRequired.has(nestedName),
        description:
          isObject(nestedProperty) && typeof nestedProperty.description === "string" ? nestedProperty.description : "",
      });
    }
  }

  return rows;
}

/** One catalogue entry per registry key; the sidebar and the generated pages use this same list. */
export function catalogueEntries() {
  const manifest = describeRegistry();
  return Object.entries(manifest.components).map(([key, component]) => ({
    key,
    slug: kebabKey(key),
    category: component.category,
    slots: [...component.slots],
    dataBinding: component.dataBinding,
    declaredBehaviors: [...component.capabilities.behaviors],
    interactions: [...component.capabilities.interactions],
    motion: [...component.capabilities.motion],
    props: propRowsOf(key, component.props),
    fields: Object.fromEntries(
      Object.entries(component.fields ?? {}).map(([path, annotation]) => [path, { ...annotation }]),
    ),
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
    "The component catalogue is generated from the SDK's design manifest at build time. Each page lists the",
    "contract's capabilities, configuration props and editable-field annotations (`kind` and `layer`), and links",
    "to its playground and the React components API reference.",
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
  const propRows = entry.props.map((prop) => {
    const annotation = entry.fields[prop.name];
    return [
      `\`${prop.name}\``,
      `\`${prop.type}\``,
      prop.required ? "yes" : "no",
      annotation?.kind ?? "",
      annotation?.layer ?? "",
      prop.description,
    ];
  });

  return `---
title: ${entry.key}
description: Capabilities and configuration props for the ${entry.key} component.
---

[All components](/components/) · [Playground](/playground/${entry.slug}/) · [React components API reference](/reference/react-components/)

## Capabilities

${renderTable(["Field", "Value"], capabilityRows)}

## Props

${renderTable(["Prop", "Type", "Required", "Kind", "Layer", "Description"], propRows)}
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
