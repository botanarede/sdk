/**
 * The deploy subpath must stay pure: no node: imports, no fetch, no environment, no randomness.
 * Synthetic data only.
 *
 * This test globs every src/deploy/*.ts file (not a hard-coded list) and checks:
 * 1. Import specifiers in all four syntactic forms are not forbidden
 * 2. Forbidden code tokens are absent
 * 3. Deploy imports only contracts and src/deploy
 */
import { describe, expect, it } from "vitest";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const DEPLOY_DIR = join(import.meta.dirname, "../../src/deploy");

/** Bare module names forbidden as imports (not node: prefixed). */
const FORBIDDEN_BARE_MODULES = new Set(["fs", "path", "net", "http", "https", "crypto", "os", "child_process"]);

/**
 * Strip comments from source code while preserving string literal contents.
 * Handles // line comments, /* block comments, and string literals (double, single, backtick).
 */
function stripComments(source: string): string {
  const result: string[] = [];
  let i = 0;
  const len = source.length;

  while (i < len) {
    const ch = source[i];

    // String literals: preserve contents
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      result.push(ch);
      i++;
      while (i < len) {
        const c = source[i];
        if (c === "\\") {
          result.push(c);
          i++;
          if (i < len) {
            result.push(source[i]);
            i++;
          }
        } else if (c === quote) {
          result.push(c);
          i++;
          break;
        } else {
          result.push(c);
          i++;
        }
      }
      continue;
    }

    // Line comment
    if (ch === "/" && i + 1 < len && source[i + 1] === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") {
        i++;
      }
      continue;
    }

    // Block comment
    if (ch === "/" && i + 1 < len && source[i + 1] === "*") {
      i += 2;
      while (i < len) {
        if (source[i] === "*" && i + 1 < len && source[i + 1] === "/") {
          i += 2;
          break;
        }
        i++;
      }
      continue;
    }

    result.push(ch);
    i++;
  }

  return result.join("");
}

/**
 * Extract import specifiers in all four syntactic forms:
 * 1. Static import ... from "x"
 * 2. Side-effect import "x"
 * 3. Dynamic import("x")
 * 4. require("x")
 */
function extractImportSpecifiers(stripped: string): string[] {
  const specifiers: string[] = [];

  // Static: import ... from "x" or import "x" (side-effect)
  const staticRegex =
    /\bimport\s+(?:(?:type\s+)?(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)(?:\s*,\s*(?:\{[^}]*\}|\*\s+as\s+\w+))?\s+from\s+)?["']([^"']+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = staticRegex.exec(stripped)) !== null) {
    specifiers.push(match[1]);
  }

  // Dynamic: import("x")
  const dynamicRegex = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
  while ((match = dynamicRegex.exec(stripped)) !== null) {
    specifiers.push(match[1]);
  }

  // require("x")
  const requireRegex = /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g;
  while ((match = requireRegex.exec(stripped)) !== null) {
    specifiers.push(match[1]);
  }

  return [...new Set(specifiers)];
}

/**
 * Check if a specifier is forbidden.
 * Forbidden: node:* or one of the bare module names.
 */
function isForbiddenSpecifier(specifier: string): boolean {
  if (specifier === "node:" || specifier.startsWith("node:")) return true;
  if (FORBIDDEN_BARE_MODULES.has(specifier)) return true;
  return false;
}

/**
 * Check if a specifier is a valid deploy import.
 * Deploy may only import from ../contracts/ or ./ (src/deploy itself).
 */
function isValidDeployImport(specifier: string): boolean {
  return specifier.startsWith("../contracts/") || specifier.startsWith("./");
}

describe("deploy purity", () => {
  let deployFiles: string[] = [];
  const fileContents = new Map<string, string>();

  it("globs every src/deploy/*.ts file", async () => {
    const entries = await readdir(DEPLOY_DIR);
    deployFiles = entries.filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts")).map((f) => join(DEPLOY_DIR, f));
    expect(deployFiles.length).toBeGreaterThan(0);

    for (const file of deployFiles) {
      const raw = await readFile(file, "utf8");
      fileContents.set(file, stripComments(raw));
    }
  });

  it("does not import node: modules or forbidden bare modules", () => {
    const violations: string[] = [];
    for (const [file, stripped] of fileContents) {
      const specifiers = extractImportSpecifiers(stripped);
      for (const spec of specifiers) {
        if (isForbiddenSpecifier(spec)) {
          violations.push(`${file}: ${spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("does not use fetch(", () => {
    for (const [file, stripped] of fileContents) {
      expect(stripped, `${file} uses fetch(`).not.toMatch(/\bfetch\s*\(/);
    }
  });

  it("does not read process.env", () => {
    for (const [file, stripped] of fileContents) {
      expect(stripped, `${file} reads process.env`).not.toMatch(/\bprocess\.env\b/);
    }
  });

  it("does not use Date (whole word)", () => {
    for (const [file, stripped] of fileContents) {
      expect(stripped, `${file} uses Date`).not.toMatch(/\bDate\b/);
    }
  });

  it("does not use Math.random", () => {
    for (const [file, stripped] of fileContents) {
      expect(stripped, `${file} uses Math.random`).not.toMatch(/\bMath\.random\b/);
    }
  });

  it("imports only from ../contracts/ or ./", () => {
    const violations: string[] = [];
    for (const [file, stripped] of fileContents) {
      const specifiers = extractImportSpecifiers(stripped);
      for (const spec of specifiers) {
        if (!isValidDeployImport(spec)) {
          violations.push(`${file}: ${spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
