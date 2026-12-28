/**
 * Boundary test for the /react/components entry point.
 *
 * Verifies that /react/components imports only from root and React (peer),
 * never from /react, /theme, or the API implementation outside the SDK.
 */
import { readdir, readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const COMPONENTS_DIR = resolve("src/react/components");

const FORBIDDEN_IMPORTS = [
  "../react/",
  "../server/",
  "../firebase/",
  "../theme/",
  "@botanarede/sdk/react",
  "@example/private-platform",
  "@example/private-platform/firebase",
  "@botanarede/sdk/theme",
];

const ALLOWED_RELATIVE_PREFIXES = [
  "./", // same directory
  "../../core/", // root types
  "../../behaviors/", // root behaviors (transitively through core)
  "../../forms/", // root forms (framework-free submission controller)
  "../../registry/", // root registry (transitively through core)
  "../../schema/", // root schema (transitively through core)
  "../../client/", // root client (transitively through core)
  "../../ports/", // root ports (transitively through core)
  "../../resolution/", // root resolution
  "../../lifecycle/", // root lifecycle
  "../../validation/", // root validation
  "../../dto/", // root DTO
  "../../interactions/", // native dialog helpers
  "../../text/", // default text catalogue (a leaf)
];

/** Same-directory modules every component may import. Any other `./` import couples two components. */
const SHARED_COMPONENT_MODULES = ["./helpers.js", "./icons.js"];

async function listTsFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && (e.name.endsWith(".ts") || e.name.endsWith(".tsx")))
    .map((e) => resolve(dir, e.name));
}

function extractImports(source: string): string[] {
  const importRegex = /(?:import|export)\s+(?:type\s+)?(?:{[^}]*}\s+from\s+|.*\s+from\s+)?['"]([^'"]+)['"]/g;
  const matches: string[] = [];
  let match;
  while ((match = importRegex.exec(source)) !== null) {
    matches.push(match[1]);
  }
  return matches;
}

describe("components entry boundary compliance", () => {
  it("does not import from /react, /server, /firebase, or /theme", async () => {
    const files = await listTsFiles(COMPONENTS_DIR);
    const violations: string[] = [];

    for (const file of files) {
      const source = await readFile(file, "utf8");
      const imports = extractImports(source);

      for (const imp of imports) {
        if (FORBIDDEN_IMPORTS.some((forbidden) => imp.includes(forbidden))) {
          violations.push(`${file}: imports "${imp}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("imports only from root-level directories, same directory, or React", async () => {
    const files = await listTsFiles(COMPONENTS_DIR);
    const unexpectedImports: string[] = [];

    for (const file of files) {
      const source = await readFile(file, "utf8");
      const imports = extractImports(source);

      for (const imp of imports) {
        // Skip package imports (react, zod, etc.)
        if (!imp.startsWith(".") && !imp.startsWith("@botanarede")) continue;

        // Check it's an allowed relative import
        const isAllowed = ALLOWED_RELATIVE_PREFIXES.some((prefix) => imp.startsWith(prefix));
        if (!isAllowed) {
          unexpectedImports.push(`${file}: imports "${imp}"`);
        }
      }
    }

    expect(unexpectedImports).toEqual([]);
  });

  it("imports no sibling component", async () => {
    const files = await listTsFiles(COMPONENTS_DIR);
    const siblingImports: string[] = [];

    for (const file of files) {
      if (basename(file) === "index.ts") continue;

      const source = await readFile(file, "utf8");
      const imports = extractImports(source);

      for (const imp of imports) {
        if (imp.startsWith("./") && !SHARED_COMPONENT_MODULES.includes(imp)) {
          siblingImports.push(`${basename(file)} imports "${imp}"`);
        }
      }
    }

    expect(siblingImports).toEqual([]);
  });

  it("uses only React as a non-local package import", async () => {
    const files = await listTsFiles(COMPONENTS_DIR);
    const externalPackages = new Set<string>();

    for (const file of files) {
      const source = await readFile(file, "utf8");
      const imports = extractImports(source);

      for (const imp of imports) {
        if (!imp.startsWith(".") && !imp.startsWith("@botanarede")) {
          // Extract package name
          const pkg = imp.startsWith("@") ? imp.split("/").slice(0, 2).join("/") : imp.split("/")[0];
          externalPackages.add(pkg);
        }
      }
    }

    // Only React is allowed as an external dependency
    expect([...externalPackages].sort()).toEqual(["react"]);
  });
});
