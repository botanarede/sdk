import { z } from "zod";
import { FONT_TOKEN_NAMES, FontStackSchema, THEME_TOKEN_NAMES } from "../schema/site-document.js";
import { isPlainCssValue, isSafeHref } from "../schema/design-values.js";

/** Integer version of the design-source adapter contract. */
export const DESIGN_SOURCE_CONTRACT_VERSION = 1;

/** The only operation names a design patch can carry. */
export const DESIGN_PATCH_OPERATION_NAMES = ["theme.setToken", "section.setProps"] as const;

/** The closed token-name list of the current design manifest. */
export const DESIGN_TOKEN_NAMES = THEME_TOKEN_NAMES;

export const MAX_DESIGN_PATCH_OPERATIONS = 100;
export const MAX_DESIGN_VALUE_DEPTH = 8;
export const MAX_DESIGN_VALUE_NODES = 2_000;
export const MAX_DESIGN_STRING_LENGTH = 4_096;
export const MAX_DESIGN_TOTAL_STRING_LENGTH = 65_536;
export const MAX_DESIGN_OBJECT_KEYS = 200;
export const MAX_DESIGN_ARRAY_ITEMS = 500;
export const MAX_DESIGN_IDENTIFIER_LENGTH = 128;

export const DESIGN_PROBLEM_CODES = [
  "INVALID_INPUT",
  "INVALID_PATCH",
  "INVALID_NODE",
  "INVALID_TARGET",
  "MISSING_TARGET",
  "UNKNOWN_NODE_KEY",
  "UNKNOWN_OPERATION",
  "UNKNOWN_COMPONENT",
  "UNKNOWN_TOKEN",
  "INVALID_TOKEN_VALUE",
  "CIRCULAR_ALIAS",
  "UNDECLARED_PROP",
  "INVALID_PROP",
  "INVALID_HREF",
  "UNSAFE_CONTENT",
  "UNSAFE_STYLE",
  "FORBIDDEN_KEY",
  "TOO_DEEP",
  "TOO_LARGE",
  "TOO_MANY_NODES",
  "TOO_MANY_OPERATIONS",
  "MANIFEST_INVALID",
] as const;

export type DesignProblemCode = (typeof DESIGN_PROBLEM_CODES)[number];

export interface DesignProblem {
  readonly code: DesignProblemCode;
  readonly path: string;
  readonly message: string;
}

export type DesignTokenName = (typeof DESIGN_TOKEN_NAMES)[number];

export const DesignTokenNameSchema = z.enum(DESIGN_TOKEN_NAMES);
/** The value of a colour token. */
export const DesignTokenValueSchema = z
  .string()
  .max(64)
  .refine(isPlainCssValue, "Token value must be a plain CSS value");

/** True for a font token: its value is a comma-separated family stack, e.g. `Open Sans, sans-serif`. */
export function isFontTokenName(token: string): boolean {
  return (FONT_TOKEN_NAMES as readonly string[]).includes(token);
}

/** The family names of a font token value. */
export function fontStackOf(value: string): string[] {
  return value.split(",").map((family) => family.trim());
}

const IdentifierSchema = z.string().min(1).max(MAX_DESIGN_IDENTIFIER_LENGTH);

const HTML_OR_SCRIPT = /<\s*\/?\s*[a-z][^>]*>/i;
const EVENT_HANDLER = /\bon[a-z]+\s*=/i;
const DANGEROUS_SCHEME = /(?:javascript|vbscript|data)\s*:/i;
const CSS_URL = /url\s*\(/i;
const CSS_EXPRESSION = /expression\s*\(/i;
const RESERVED_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const PROTECTED_PROP_KEYS = new Set([
  "binding",
  "declarations",
  "operations",
  "endpoints",
  "featureflags",
  "features",
  "jsonld",
  "tagmanager",
  "host",
  "baseurl",
  "pageid",
  "route",
]);
const URL_KEYS = new Set([
  "href",
  "url",
  "uri",
  "src",
  "image",
  "logo",
  "icon",
  "poster",
  "avatar",
  "desktopimage",
  "mobileimage",
]);

function isUrlKey(key: string): boolean {
  const lower = key.toLowerCase();
  return URL_KEYS.has(lower) || lower.endsWith("href") || lower.endsWith("url");
}

function looksLikeCss(value: string): boolean {
  return (
    /(?:^|;)\s*[a-z-]+\s*:\s*[^;]+;/i.test(value) ||
    /@(?:media|import|supports|font-face)\b/i.test(value) ||
    CSS_URL.test(value) ||
    CSS_EXPRESSION.test(value)
  );
}

function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export interface DesignValueIssue {
  readonly code: DesignProblemCode;
  readonly path: readonly (string | number)[];
  readonly message: string;
}

/**
 * Iterative safety check for an untrusted JSON value. It runs before Zod so a deeply nested or cyclic
 * value is refused without a recursive parser overflow.
 */
export function inspectDesignValue(
  root: unknown,
  basePath: readonly (string | number)[] = [],
): readonly DesignValueIssue[] {
  const issues: DesignValueIssue[] = [];
  const seen = new WeakSet<object>();
  const stack: { value: unknown; path: readonly (string | number)[]; depth: number }[] = [
    { value: root, path: basePath, depth: 0 },
  ];
  let nodes = 0;
  let totalStringLength = 0;

  const add = (code: DesignProblemCode, path: readonly (string | number)[], message: string) => {
    if (issues.length < 100) issues.push({ code, path, message });
  };

  while (stack.length > 0) {
    const current = stack.pop()!;
    nodes += 1;
    if (nodes > MAX_DESIGN_VALUE_NODES) {
      add("TOO_MANY_NODES", current.path, "Value contains too many nodes");
      break;
    }
    if (current.depth > MAX_DESIGN_VALUE_DEPTH) {
      add("TOO_DEEP", current.path, "Value is nested too deeply");
      continue;
    }

    const value = current.value;
    if (value === null || typeof value === "boolean") continue;
    if (typeof value === "string") {
      totalStringLength += value.length;
      if (value.length > MAX_DESIGN_STRING_LENGTH || totalStringLength > MAX_DESIGN_TOTAL_STRING_LENGTH) {
        add("TOO_LARGE", current.path, "String value is too large");
        continue;
      }
      const key = typeof current.path.at(-1) === "string" ? String(current.path.at(-1)) : "";
      const lowerKey = key.toLowerCase();
      if (lowerKey === "style" || lowerKey === "css" || lowerKey === "csstext") {
        add("UNSAFE_STYLE", current.path, "Free CSS is not accepted");
        continue;
      }
      if (isUrlKey(key) && !isSafeHref(value)) {
        add("INVALID_HREF", current.path, "Link target is not allowed");
        continue;
      }
      if (DANGEROUS_SCHEME.test(value) || EVENT_HANDLER.test(value) || HTML_OR_SCRIPT.test(value)) {
        add("UNSAFE_CONTENT", current.path, "Active markup or script is not accepted");
        continue;
      }
      if (looksLikeCss(value)) {
        add("UNSAFE_STYLE", current.path, "Free CSS is not accepted");
        continue;
      }
      continue;
    }
    if (typeof value === "number") {
      if (!Number.isFinite(value)) add("INVALID_PROP", current.path, "Number must be finite");
      continue;
    }
    if (typeof value !== "object") {
      add("INVALID_PROP", current.path, "Value must be JSON-serializable");
      continue;
    }
    if (seen.has(value)) {
      add("TOO_DEEP", current.path, "Cyclic values are not accepted");
      continue;
    }
    seen.add(value);

    if (Array.isArray(value)) {
      if (value.length > MAX_DESIGN_ARRAY_ITEMS) {
        add("TOO_LARGE", current.path, "Array has too many items");
        continue;
      }
      for (let index = value.length - 1; index >= 0; index -= 1) {
        stack.push({ value: value[index], path: [...current.path, index], depth: current.depth + 1 });
      }
      continue;
    }

    if (!isPlainObject(value)) {
      add("INVALID_PROP", current.path, "Value must be a plain JSON object");
      continue;
    }
    const entries = Object.entries(value);
    if (entries.length > MAX_DESIGN_OBJECT_KEYS) {
      add("TOO_LARGE", current.path, "Object has too many keys");
      continue;
    }
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      const [key, child] = entries[index]!;
      if (key.length > MAX_DESIGN_IDENTIFIER_LENGTH) {
        add("TOO_LARGE", [...current.path, key], "Property name is too long");
        continue;
      }
      if (RESERVED_KEYS.has(key)) {
        add("FORBIDDEN_KEY", [...current.path, key], "Reserved property name is not accepted");
        continue;
      }
      if (PROTECTED_PROP_KEYS.has(key.toLowerCase())) {
        add("FORBIDDEN_KEY", [...current.path, key], "This operation does not address that field");
        continue;
      }
      if (key.toLowerCase() === "style" || key.toLowerCase() === "csstext") {
        add("UNSAFE_STYLE", [...current.path, key], "Free CSS is not accepted");
        continue;
      }
      stack.push({ value: child, path: [...current.path, key], depth: current.depth + 1 });
    }
  }
  return issues;
}

const PropsSchema = z
  .unknown()
  .superRefine((props, context) => {
    // Inspect the raw value before Zod's record parser can drop an own `__proto__` key.
    for (const issue of inspectDesignValue(props, ["props"])) {
      context.addIssue({
        code: "custom",
        message: `${issue.code}: ${issue.message}`,
        path: [...issue.path],
        params: { reason: issue.code },
      });
    }
  })
  .pipe(z.record(z.string(), z.unknown()));

export const ThemeSetTokenOperationSchema = z
  .object({
    op: z.literal("theme.setToken"),
    token: DesignTokenNameSchema,
    value: z.string(),
  })
  .strict()
  .superRefine((operation, context) => {
    const valid = isFontTokenName(operation.token)
      ? FontStackSchema.safeParse(fontStackOf(operation.value)).success
      : DesignTokenValueSchema.safeParse(operation.value).success;
    if (!valid) {
      context.addIssue({
        code: "custom",
        message: "INVALID_TOKEN_VALUE: the value does not fit this token",
        path: ["value"],
        params: { reason: "INVALID_TOKEN_VALUE" },
      });
    }
  });

export const SectionSetPropsOperationSchema = z
  .object({
    op: z.literal("section.setProps"),
    pageId: IdentifierSchema,
    sectionId: IdentifierSchema,
    props: PropsSchema,
  })
  .strict();

export const DesignPatchOperationSchema = z.discriminatedUnion("op", [
  ThemeSetTokenOperationSchema,
  SectionSetPropsOperationSchema,
]);

export const DesignPatchSchema = z
  .object({
    operations: z.array(DesignPatchOperationSchema),
  })
  .strict()
  .superRefine((patch, context) => {
    if (patch.operations.length > MAX_DESIGN_PATCH_OPERATIONS) {
      context.addIssue({
        code: "custom",
        message: `TOO_MANY_OPERATIONS: at most ${MAX_DESIGN_PATCH_OPERATIONS} operations are accepted`,
        path: ["operations"],
        params: { reason: "TOO_MANY_OPERATIONS" },
      });
    }
  });

export type ThemeSetTokenOperation = z.infer<typeof ThemeSetTokenOperationSchema>;
export type SectionSetPropsOperation = z.infer<typeof SectionSetPropsOperationSchema>;
export type DesignPatchOperation = z.infer<typeof DesignPatchOperationSchema>;
export type DesignPatch = z.infer<typeof DesignPatchSchema>;

/** A small, frozen, valid patch used by docs and tests. */
export const DESIGN_PATCH_EXAMPLE: DesignPatch = {
  operations: [
    { op: "theme.setToken", token: "bg", value: "#ffffff" },
    {
      op: "section.setProps",
      pageId: "home",
      sectionId: "intro",
      props: { heading: "Synthetic heading" },
    },
  ],
};
