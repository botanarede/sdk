/**
 * Token resolution — direct-path dot-notation lookup.
 *
 * Resolves a dot-notation path against a data context. No template syntax;
 * the path is a literal property chain like "config.name" or "page.title".
 *
 * Architecture: deterministic resolution.
 */
import type { ResolutionDiagnostic } from "./resolution-plan.js";

/**
 * Result of a token resolution attempt.
 */
export type TokenResult =
  | { readonly found: true; readonly value: unknown }
  | { readonly found: false; readonly diagnostic: ResolutionDiagnostic };

/**
 * Resolve a dot-notation token path against a context object.
 *
 * Traverses the context using each segment of the dot-separated path.
 * Returns the found value or a diagnostic if any segment is missing.
 *
 * @param path - Dot-notation path (e.g., "config.name", "page.title")
 * @param context - The object to resolve against
 * @returns TokenResult with either the found value or a diagnostic
 */
export function resolveToken(
  path: string,
  context: Readonly<Record<string, unknown>>,
): TokenResult {
  if (path === "") {
    return {
      found: false,
      diagnostic: {
        code: "TOKEN_NOT_FOUND",
        message: `Token path is empty`,
        path,
      },
    };
  }

  const segments = path.split(".");

  // Reject empty segments (leading/trailing/consecutive dots)
  if (segments.some((s) => s === "")) {
    return {
      found: false,
      diagnostic: {
        code: "TOKEN_NOT_FOUND",
        message: `Token "${path}" is invalid: path contains empty segments`,
        path,
      },
    };
  }

  let current: unknown = context;

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];

    if (current === null || current === undefined) {
      return {
        found: false,
        diagnostic: {
          code: "TOKEN_NOT_FOUND",
          message: `Token "${path}" not found: "${segments.slice(0, i).join(".")}" is ${current === null ? "null" : "undefined"}`,
          path,
        },
      };
    }

    if (typeof current !== "object") {
      return {
        found: false,
        diagnostic: {
          code: "TOKEN_NOT_FOUND",
          message: `Token "${path}" not found: "${segments.slice(0, i).join(".")}" is not an object (got ${typeof current})`,
          path,
        },
      };
    }

    const obj = current as Record<string, unknown>;
    if (!Object.hasOwn(obj, segment)) {
      return {
        found: false,
        diagnostic: {
          code: "TOKEN_NOT_FOUND",
          message: `Token "${path}" not found: property "${segment}" does not exist at "${segments.slice(0, i).join(".") || "root"}"`,
          path,
        },
      };
    }

    current = obj[segment];
  }

  return { found: true, value: current };
}
