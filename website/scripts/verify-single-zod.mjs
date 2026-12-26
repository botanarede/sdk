/**
 * The docs site and the linked SDK must use one zod installation.
 *
 * `@botanarede/sdk` is `link:..`, so its peer dependencies resolve from the repository root install. The site keeps
 * no direct zod dependency and resolves that same copy. A second copy would give Zod schemas two internal
 * instances, and `z.toJSONSchema` must run through the SDK's instance. Run as part of `pnpm build`.
 */
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const websiteDirectory = fileURLToPath(new URL("..", import.meta.url));
const websiteRequire = createRequire(path.join(websiteDirectory, "package.json"));

/** Resolve a package's manifest through the real path of its installation. */
function resolveManifest(require, packageName, from) {
  try {
    return realpathSync(require.resolve(`${packageName}/package.json`));
  } catch {
    throw new Error(`Cannot resolve ${packageName} from ${from}. Run pnpm install at the repository root first.`);
  }
}

const websiteZod = resolveManifest(websiteRequire, "zod", "website/");
const sdkManifest = resolveManifest(websiteRequire, "@botanarede/sdk", "website/");
const sdkZod = resolveManifest(createRequire(sdkManifest), "zod", "the linked SDK");

if (websiteZod !== sdkZod) {
  console.error("The docs site and the linked SDK resolve different zod copies:");
  console.error(`  website/:    ${websiteZod}`);
  console.error(`  linked SDK:  ${sdkZod}`);
  console.error("Remove the extra zod dependency from website/ or dedupe the install so both resolve one copy.");
  process.exit(1);
}

console.log(`Single zod: ${path.relative(websiteDirectory, websiteZod)}`);
