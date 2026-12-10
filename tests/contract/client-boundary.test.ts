/**
 * Boundary test — verifies that root client and ports modules
 * contain no React or provider (firebase) imports.
 *
 * Rule: root contains no React or provider import (inward dependencies, Port-based services).
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SRC_ROOT = join(import.meta.dirname, "../../src");

/**
 * Recursively collect all .ts files from a directory.
 */
function collectTsFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(full));
    } else if (entry.name.endsWith(".ts")) {
      files.push(full);
    }
  }
  return files;
}

describe("Port and Client module boundary checks", () => {
  const portsDir = join(SRC_ROOT, "contracts", "ports"); // ports are API contracts
  const clientDir = join(SRC_ROOT, "client");

  const portFiles = collectTsFiles(portsDir);
  const clientFiles = collectTsFiles(clientDir);
  const allFiles = [...portFiles, ...clientFiles];

  const FORBIDDEN_IMPORTS = [
    /from\s+["']react["']/,
    /from\s+["']firebase/,
    /from\s+["']next/,
    /from\s+["']\.\.\/react/,
    /from\s+["']\.\.\/server/,
    /from\s+["']\.\.\/firebase/,
    /import\s+.*["']react["']/,
    /import\s+.*["']firebase/,
    /require\s*\(\s*["']react["']\s*\)/,
    /require\s*\(\s*["']firebase/,
  ];

  for (const file of allFiles) {
    const relativePath = file.replace(SRC_ROOT + "/", "");

    it(`${relativePath} has no React/provider/server imports`, () => {
      const content = readFileSync(file, "utf8");
      for (const pattern of FORBIDDEN_IMPORTS) {
        const match = content.match(pattern);
        expect(match, `Found forbidden import in ${relativePath}: ${match?.[0]}`).toBeNull();
      }
    });
  }

  it("ports directory contains only type definitions (no runtime framework code)", () => {
    for (const file of portFiles) {
      const content = readFileSync(file, "utf8");
      // Port files should not contain class implementations that depend on external frameworks
      expect(content).not.toMatch(/from\s+["']firebase/);
      expect(content).not.toMatch(/from\s+["']react/);
    }
  });

  it("client directory imports only from ports, the API header names and schema (inward dependency)", () => {
    for (const file of clientFiles) {
      const content = readFileSync(file, "utf8");
      const imports = content.match(/from\s+["'][^"']+["']/g) || [];
      for (const imp of imports) {
        // Allow: relative imports within client, imports from ports, schema, vitest
        const target = imp.replace(/from\s+["']/, "").replace(/["']$/, "");
        const allowed =
          target.startsWith("./") || // relative within client
          target.startsWith("../contracts/ports/") || // ports (inward, contracts)
          target === "../contracts/api-headers.js" || // API header names (inward, contracts, types only)
          target.startsWith("../schema/") || // schema (inward)
          target === "vitest"; // test framework

        expect(
          allowed,
          `client module imports from disallowed path: ${target} in ${file.replace(SRC_ROOT + "/", "")}`,
        ).toBe(true);
      }
    }
  });
});
