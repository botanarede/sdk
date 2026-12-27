import type { DesignProblem, DesignProblemCode } from "./patch.js";

type JsonSchema = boolean | { readonly [key: string]: unknown };
type Path = readonly (string | number)[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function pathString(path: Path): string {
  return path.reduce<string>(
    (result, part) => (typeof part === "number" ? `${result}[${part}]` : `${result}${result ? "." : ""}${part}`),
    "",
  );
}

function sameJson(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

function issue(code: DesignProblemCode, path: Path, message: string): DesignProblem {
  return { code, path: pathString(path), message };
}

function matchesType(value: unknown, type: string): boolean {
  switch (type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    case "array":
      return Array.isArray(value);
    case "object":
      return isRecord(value);
    default:
      return true;
  }
}

/**
 * Small validator for the JSON Schema subset emitted by `describeRegistry()`. Unknown keywords are
 * annotations only; declared properties, required fields and additional-property rules are enforced.
 */
export function validateJsonSchemaValue(value: unknown, schema: JsonSchema, path: Path = []): readonly DesignProblem[] {
  if (schema === true) return [];
  if (schema === false) return [issue("INVALID_PROP", path, "Value is not allowed")];
  if (!isRecord(schema)) return [];

  const alternatives = [schema.anyOf, schema.oneOf].find(Array.isArray) as readonly JsonSchema[] | undefined;
  if (alternatives) {
    const results = alternatives.map((candidate) => validateJsonSchemaValue(value, candidate, path));
    const accepted = results.filter((result) => result.length === 0).length;
    if (schema.oneOf !== undefined ? accepted === 1 : accepted > 0) return [];
    return [issue("INVALID_PROP", path, "Value does not match any declared shape")];
  }
  if (Array.isArray(schema.allOf)) {
    return schema.allOf.flatMap((candidate) => validateJsonSchemaValue(value, candidate as JsonSchema, path));
  }

  const type = schema.type;
  if (typeof type === "string" && !matchesType(value, type)) {
    return [issue("INVALID_PROP", path, `Value must be ${type}`)];
  }
  if (
    Array.isArray(type) &&
    !type.some((candidate) => typeof candidate === "string" && matchesType(value, candidate))
  ) {
    return [issue("INVALID_PROP", path, "Value has the wrong type")];
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((candidate) => sameJson(value, candidate))) {
    return [issue("INVALID_PROP", path, "Value is not one of the declared choices")];
  }
  if ("const" in schema && !sameJson(value, schema.const)) {
    return [issue("INVALID_PROP", path, "Value is not the declared constant")];
  }

  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) {
      return [issue("INVALID_PROP", path, "String is too short")];
    }
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) {
      return [issue("INVALID_PROP", path, "String is too long")];
    }
    if (typeof schema.pattern === "string") {
      try {
        if (!new RegExp(schema.pattern).test(value)) {
          return [issue("INVALID_PROP", path, "String does not match the declared pattern")];
        }
      } catch {
        // A malformed manifest pattern is a manifest problem; leave acceptance to the contract schema.
      }
    }
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) {
      return [issue("INVALID_PROP", path, "Number is below the declared minimum")];
    }
    if (typeof schema.maximum === "number" && value > schema.maximum) {
      return [issue("INVALID_PROP", path, "Number is above the declared maximum")];
    }
  }

  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) {
      return [issue("INVALID_PROP", path, "Array has too few items")];
    }
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) {
      return [issue("INVALID_PROP", path, "Array has too many items")];
    }
    const items = schema.items;
    if (Array.isArray(items)) {
      return value.flatMap((entry, index) =>
        index < items.length ? validateJsonSchemaValue(entry, items[index] as JsonSchema, [...path, index]) : [],
      );
    }
    if (items !== undefined) {
      return value.flatMap((entry, index) => validateJsonSchemaValue(entry, items as JsonSchema, [...path, index]));
    }
    return [];
  }

  if (!isRecord(value)) return [];

  const properties = isRecord(schema.properties) ? schema.properties : {};
  const required = Array.isArray(schema.required)
    ? schema.required.filter((key): key is string => typeof key === "string")
    : [];
  const issues: DesignProblem[] = [];
  for (const key of required) {
    if (!(key in value)) issues.push(issue("INVALID_PROP", [...path, key], "Required property is missing"));
  }

  const patternProperties = isRecord(schema.patternProperties) ? schema.patternProperties : {};
  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];
    if (key in properties) {
      issues.push(...validateJsonSchemaValue(child, properties[key] as JsonSchema, childPath));
      continue;
    }
    const matchingPatterns = Object.entries(patternProperties).filter(([pattern]) => {
      try {
        return new RegExp(pattern).test(key);
      } catch {
        return false;
      }
    });
    if (matchingPatterns.length > 0) {
      for (const [, patternSchema] of matchingPatterns) {
        issues.push(...validateJsonSchemaValue(child, patternSchema as JsonSchema, childPath));
      }
      continue;
    }
    const additional = schema.additionalProperties;
    if (additional === true) continue;
    if (isRecord(additional)) {
      issues.push(...validateJsonSchemaValue(child, additional as JsonSchema, childPath));
      continue;
    }
    // The design manifest is a closed projection even though plain JSON Schema treats an omitted
    // additionalProperties as allowed. Passthrough contracts emit `additionalProperties: {}` instead.
    issues.push(issue("UNDECLARED_PROP", childPath, "Property is not declared by the component"));
  }
  return issues;
}
