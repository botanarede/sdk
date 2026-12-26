/**
 * Entry-point and peer data for the documentation site.
 *
 * Everything is read from the package manifest: one row per `exports` key (the manifest itself is
 * not an entry), the framework requirement from the export directory rule (entries under `/react`
 * need React; every other entry loads without a framework), and the peer table from
 * `peerDependencies` and `peerDependenciesMeta`. API reference links use the same entry naming as
 * the reference build, so a new export appears here and in the sidebar without a content edit.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(path.join(process.cwd(), "package.json"));

function readManifest() {
  const manifestPath = require.resolve("@botanarede/sdk/package.json");
  return JSON.parse(readFileSync(manifestPath, "utf8"));
}

function referencePath(exportKey) {
  const entryName = exportKey === "." ? "sdk" : exportKey.slice(2).replaceAll("/", "-");
  return `/reference/${entryName}/`;
}

/** One entry per package export, plus the peer dependency table. */
export function entryPointData() {
  const manifest = readManifest();
  const entries = Object.keys(manifest.exports)
    .filter((exportKey) => exportKey !== "./package.json")
    .map((exportKey) => ({
      exportKey,
      importPath: exportKey === "." ? manifest.name : `${manifest.name}/${exportKey.slice(2)}`,
      framework: exportKey === "./react" || exportKey.startsWith("./react/") ? "React" : "None",
      reference: referencePath(exportKey),
    }));

  const peers = Object.entries(manifest.peerDependencies ?? {}).map(([name, range]) => ({
    name,
    range,
    optional: manifest.peerDependenciesMeta?.[name]?.optional === true,
  }));

  return { entries, peers };
}
