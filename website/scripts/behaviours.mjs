/**
 * Behaviour reference data for the documentation site.
 *
 * The page reads public exports only: the kind list is `BehaviorTypeSchema.options`, each payload
 * table comes from the exported payload schema whose `kind` literal matches that kind, and static
 * handler presence comes from `STATIC_BEHAVIOR_KINDS`. No source file or deep import is read, so an
 * internal refactor cannot change this page without changing the public surface. A kind without
 * exactly one exported payload schema fails the build.
 */
import * as sdk from "@botanarede/sdk";
import { z } from "zod";

const exportedPayloadSchemas = Object.entries(sdk)
  .filter(([name, value]) => name.endsWith("PayloadSchema") && value !== null && typeof value === "object")
  .map(([, schema]) => schema);

function schemaForKind(kind) {
  const matches = exportedPayloadSchemas.filter((schema) => {
    try {
      return z.toJSONSchema(schema, { io: "input" }).properties?.kind?.const === kind;
    } catch {
      return false;
    }
  });

  if (matches.length !== 1) {
    throw new Error(`Behaviour kind "${kind}" has ${matches.length} exported payload schemas; expected exactly one.`);
  }
  return matches[0];
}

function typeOf(node) {
  if (node === true) return "unknown";
  if (node === false) return "never";
  if (Object.hasOwn(node, "const")) return `literal ${JSON.stringify(node.const)}`;
  if (Array.isArray(node.enum)) {
    const base = typeof node.type === "string" ? `${node.type} ` : "";
    return `${base}(${node.enum.map((value) => JSON.stringify(value)).join(" | ")})`;
  }
  if (Array.isArray(node.type)) return node.type.join(" | ");
  if (["string", "number", "integer", "boolean", "null"].includes(node.type)) return node.type;
  if (node.type === "array") {
    return `array<${node.items === undefined ? "unknown" : typeOf(node.items)}>`;
  }
  if (node.type === "object" || node.properties !== undefined || node.additionalProperties !== undefined) {
    if (node.properties !== undefined && Object.keys(node.properties).length > 0) return "object";
    if (node.additionalProperties !== null && typeof node.additionalProperties === "object") {
      return `record<string, ${typeOf(node.additionalProperties)}>`;
    }
    return node.additionalProperties === true ? "record<string, unknown>" : "object";
  }
  return "unknown";
}

function payloadRows(schema) {
  const jsonSchema = z.toJSONSchema(schema, { io: "input" });
  const required = new Set(Array.isArray(jsonSchema.required) ? jsonSchema.required : []);
  return Object.entries(jsonSchema.properties ?? {}).map(([name, property]) => ({
    name,
    type: typeOf(property),
    required: required.has(name),
  }));
}

/** One section per public behaviour kind, in the order the public enum declares them. */
export function behaviourData() {
  const staticKinds = new Set(sdk.STATIC_BEHAVIOR_KINDS);
  return sdk.BehaviorTypeSchema.options.map((kind) => ({
    kind,
    staticHandler: staticKinds.has(kind),
    payload: payloadRows(schemaForKind(kind)),
  }));
}
