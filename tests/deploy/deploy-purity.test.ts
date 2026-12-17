/**
 * The deploy subpath must stay pure: no node: imports, no fetch, no environment, no randomness.
 * Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const GENERATORS_PATH = join(import.meta.dirname, "../../src/deploy/generators.ts");
const INDEX_PATH = join(import.meta.dirname, "../../src/deploy/index.ts");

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

describe("generators.ts purity", () => {
  let stripped: string;

  it("loads and strips comments", async () => {
    const raw = await readFile(GENERATORS_PATH, "utf8");
    stripped = stripComments(raw);
    expect(stripped.length).toBeGreaterThan(0);
  });

  it("does not import node: modules", () => {
    expect(stripped).not.toMatch(/["']node:/);
  });

  it("does not use fetch()", () => {
    expect(stripped).not.toMatch(/\bfetch\(/);
  });

  it("does not read process.env", () => {
    expect(stripped).not.toMatch(/process\.env/);
  });

  it("does not use child_process", () => {
    expect(stripped).not.toMatch(/child_process/);
  });

  it("does not use Date", () => {
    expect(stripped).not.toMatch(/\bDate\b/);
  });

  it("does not use Math.random", () => {
    expect(stripped).not.toMatch(/Math\.random/);
  });
});

describe("index.ts purity", () => {
  let stripped: string;

  it("loads and strips comments", async () => {
    const raw = await readFile(INDEX_PATH, "utf8");
    stripped = stripComments(raw);
    expect(stripped.length).toBeGreaterThan(0);
  });

  it("does not import node: modules", () => {
    expect(stripped).not.toMatch(/["']node:/);
  });

  it("does not use fetch()", () => {
    expect(stripped).not.toMatch(/\bfetch\(/);
  });

  it("does not read process.env", () => {
    expect(stripped).not.toMatch(/process\.env/);
  });

  it("does not use child_process", () => {
    expect(stripped).not.toMatch(/child_process/);
  });

  it("does not use Date", () => {
    expect(stripped).not.toMatch(/\bDate\b/);
  });

  it("does not use Math.random", () => {
    expect(stripped).not.toMatch(/Math\.random/);
  });
});

describe("import purity", () => {
  it("generators.ts imports only from ../contracts/ or ./", async () => {
    const raw = await readFile(GENERATORS_PATH, "utf8");
    const stripped = stripComments(raw);
    const specifiers: string[] = [];
    const regex = /from\s*["']([^"']+)["']/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(stripped)) !== null) {
      specifiers.push(match[1]);
    }
    expect(specifiers.length).toBeGreaterThan(0);
    for (const spec of specifiers) {
      expect(spec.startsWith("../contracts/") || spec.startsWith("./")).toBe(true);
    }
  });

  it("index.ts imports only from ../contracts/ or ./", async () => {
    const raw = await readFile(INDEX_PATH, "utf8");
    const stripped = stripComments(raw);
    const specifiers: string[] = [];
    const regex = /from\s*["']([^"']+)["']/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(stripped)) !== null) {
      specifiers.push(match[1]);
    }
    expect(specifiers.length).toBeGreaterThan(0);
    for (const spec of specifiers) {
      expect(spec.startsWith("../contracts/") || spec.startsWith("./")).toBe(true);
    }
  });
});
