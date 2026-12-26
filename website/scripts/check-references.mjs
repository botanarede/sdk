/**
 * Stale-reference check for hand-written documentation prose.
 *
 * Generated pages follow the code; prose does not. This scans `website/src`
 * (generated content excluded) plus the repository documents rendered on the
 * site, except the changelog, which names removed paths on purpose. It flags:
 * an `@botanarede/sdk/<subpath>` that is not in the package `exports`, a
 * component key in code formatting that is not in the registry, and a
 * behaviour kind that is not in `BehaviorTypeSchema`. Every failure names the
 * file, line and token.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import * as sdk from "@botanarede/sdk";

import { architectureDocuments } from "./repository-docs.mjs";

const websiteRoot = process.cwd();
const repositoryRoot = path.resolve(websiteRoot, "..");
const require = createRequire(path.join(websiteRoot, "package.json"));
const manifest = JSON.parse(readFileSync(require.resolve("@botanarede/sdk/package.json"), "utf8"));

const exportSubpaths = new Set(Object.keys(manifest.exports).map((key) => (key === "." ? "" : key.slice(2))));
const componentKeys = new Set(Object.keys(sdk.V1_COMPONENT_CONTRACTS));
const behaviourKinds = new Set(sdk.BehaviorTypeSchema.options);
const exportedSymbols = new Set(Object.keys(sdk));
for (const subpath of exportSubpaths) {
  if (!subpath || subpath === "package.json") continue;
  try {
    const entry = await import(`@botanarede/sdk/${subpath}`);
    for (const name of Object.keys(entry)) exportedSymbols.add(name);
  } catch {
    // An entry that cannot load here contributes no symbols; registry keys still apply.
  }
}
// Component keys share these endings; a code-formatted name with one of them
// that is neither a registry key nor an exported symbol reads as a stale key.
const COMPONENT_SUFFIX =
  /(Section|Tabs|Grid|Carousel|Gallery|Accordion|Banner|Dialog|Form|Footer|Page|List|Display|Media|Data)$/;

function* walk(directory) {
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}

const GENERATED = [
  path.join(websiteRoot, "src/content/docs/components"),
  path.join(websiteRoot, "src/content/docs/reference"),
];
const files = [
  ...[...walk(path.join(websiteRoot, "src"))]
    .filter((file) => /\.(md|mdx|astro)$/.test(file))
    .filter((file) => !GENERATED.some((dir) => file.startsWith(dir + path.sep)))
    .map((file) => ({ file, label: path.relative(repositoryRoot, file) })),
  ...architectureDocuments().map((document) => ({
    file: path.join(repositoryRoot, document.source),
    label: document.source,
  })),
];

const failures = [];
function flag(label, lineNumber, token, reason) {
  failures.push(`${label}:${lineNumber}: ${token} (${reason})`);
}

for (const { file, label } of files) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    for (const match of line.matchAll(/@botanarede\/sdk(?:\/([a-z0-9][a-z0-9/-]*))?/g)) {
      const subpath = (match[1] ?? "").replace(/\/$/, "");
      if (!exportSubpaths.has(subpath)) {
        flag(label, lineNumber, match[0], "not in package exports");
      }
    }
    for (const match of line.matchAll(/`([A-Z][A-Za-z0-9]*)`/g)) {
      const token = match[1];
      if (COMPONENT_SUFFIX.test(token) && !componentKeys.has(token) && !exportedSymbols.has(token)) {
        flag(label, lineNumber, token, "not a registry component key");
      }
    }
    for (const match of line.matchAll(/"type"\s*:\s*"([A-Z][A-Za-z0-9]*)"/g)) {
      if (!componentKeys.has(match[1])) {
        flag(label, lineNumber, match[1], "not a registry component key");
      }
    }
    if (/behavio/i.test(line)) {
      for (const match of line.matchAll(/`([a-z][a-z0-9]*(?:-[a-z0-9]+)+)`/g)) {
        if (!behaviourKinds.has(match[1])) {
          flag(label, lineNumber, match[1], "not a behaviour kind");
        }
      }
    }
  });
}

if (failures.length > 0) {
  console.error(`Stale documentation references (${failures.length}):`);
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}
console.log(`Reference check passed over ${files.length} files.`);
