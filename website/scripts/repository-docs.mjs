/**
 * Repository documents rendered on the documentation site, read in place.
 *
 * The changelog, every architecture decision record and four guides live at the
 * repository root and under `docs/`. This module lists them from those sources at
 * build time, so adding a changelog entry or a decision record shows on the site
 * with no edit under `website/src/content` and no copy under `website/`.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

// The site builds with `website/` as the working directory, so the repository root is its parent.
const repositoryRoot = path.resolve(process.cwd(), "..");

const GUIDES = ["connectors.md", "deploy-static.md", "dock.md", "tag-manager-and-consent.md"];

function readDocument(relativePath) {
  const markdown = readFileSync(path.join(repositoryRoot, relativePath), "utf8");
  const heading = markdown.match(/^#\s+(.+)$/m);
  return {
    slug: path.basename(relativePath, ".md"),
    title: heading ? heading[1].trim() : path.basename(relativePath, ".md"),
    source: relativePath,
    body: heading ? markdown.replace(heading[0], "").trimStart() : markdown,
  };
}

/** The changelog document, rendered as its own page. */
export function changelogDocument() {
  return readDocument("CHANGELOG.md");
}

/** Decision records first (in file order), then the guides, for the architecture area. */
export function architectureDocuments() {
  const decisions = readdirSync(path.join(repositoryRoot, "docs", "adr"))
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => readDocument(path.join("docs", "adr", name)));
  const guides = GUIDES.map((name) => readDocument(path.join("docs", name)));
  return [...decisions, ...guides];
}
