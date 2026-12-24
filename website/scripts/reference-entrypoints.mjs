import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const websiteDirectory = fileURLToPath(new URL("..", import.meta.url));
const packageDirectory = path.resolve(websiteDirectory, "..");
const generatedDirectory = path.join(websiteDirectory, ".reference-entrypoints");

/**
 * Create one TypeDoc entry point per package export, except the package manifest.
 * The package's root export is written as `sdk` so it has a readable page name.
 */
export function getExportEntryPoints() {
  const packageJson = JSON.parse(readFileSync(path.join(packageDirectory, "package.json"), "utf8"));
  const exportEntries = Object.entries(packageJson.exports).filter(([key]) => key !== "./package.json");

  mkdirSync(generatedDirectory, { recursive: true });

  const seenTypesPaths = new Set();

  return exportEntries.map(([exportKey, exportTarget]) => {
    const typesPath = typeof exportTarget === "string" ? exportTarget : exportTarget.types;
    if (!typesPath) {
      throw new Error(`The ${exportKey} export has no types entry.`);
    }

    const absoluteTypesPath = path.resolve(packageDirectory, typesPath);
    if (!existsSync(absoluteTypesPath)) {
      throw new Error(
        `Missing ${path.relative(packageDirectory, absoluteTypesPath)}. Run pnpm build at the repository root first.`,
      );
    }

    const entryName = exportKey === "." ? "sdk" : exportKey.slice(2).replaceAll("/", "-");
    const entryPath = path.join(generatedDirectory, `${entryName}.ts`);
    const relativeTypesPath = path
      .relative(generatedDirectory, absoluteTypesPath)
      .replace(/\\/g, "/")
      .replace(/\.d\.ts$/, "");
    const importPath = relativeTypesPath.startsWith(".") ? relativeTypesPath : `./${relativeTypesPath}`;

    const isDuplicate = seenTypesPaths.has(typesPath);
    seenTypesPaths.add(typesPath);

    if (isDuplicate) {
      const typeName = `${entryName
        .split("-")
        .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
        .join("")}Entry`;
      writeFileSync(
        entryPath,
        `/**\n * API surface of the \`@botanarede/sdk/${exportKey.slice(2)}\` export.\n */\nexport type ${typeName} = typeof import('${importPath}');\n`,
      );
    } else {
      writeFileSync(entryPath, `export * from '${importPath}';\n`);
    }

    return entryPath;
  });
}
