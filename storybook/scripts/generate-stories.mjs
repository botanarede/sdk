/** Write one CSF file per registry component into `stories/generated/` (gitignored). Run by `dev` and `build`. */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeRegistry } from "@botanarede/sdk";
import { checkPreviews, previewModule, previewSources } from "./preview-sources.mjs";

const app = fileURLToPath(new URL("..", import.meta.url));
// The docs playground already keeps one synthetic config per registry key.
const fixtureDirectory = path.join(app, "..", "website", "fixtures");
const output = path.join(app, "stories", "generated");

const fixtures = Object.fromEntries(
  readdirSync(fixtureDirectory)
    .filter((file) => file.endsWith(".json"))
    .map((file) => [path.basename(file, ".json"), JSON.parse(readFileSync(path.join(fixtureDirectory, file), "utf8"))]),
);

const manifest = describeRegistry();
const { previews, problems } = previewSources(manifest, fixtures);
problems.push(...checkPreviews(manifest, previews));
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
for (const preview of previews) {
  writeFileSync(path.join(output, `${preview.slug}.stories.js`), previewModule(preview));
}
console.log(`Generated ${previews.length} stories`);
