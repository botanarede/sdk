import { access, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";

const declarationsRoot = resolve(process.argv[2] ?? "dist");

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function normalizeDirectory(directory) {
  const entries = await readdir(directory, { withFileTypes: true });

  await Promise.all(
    entries.map(async (entry) => {
      const source = resolve(directory, entry.name);

      if (entry.isDirectory()) {
        await normalizeDirectory(source);
        return;
      }

      if (!entry.isFile() || !source.endsWith(".d.mts")) {
        return;
      }

      const destination = `${source.slice(0, -6)}.d.ts`;

      if (await exists(destination)) {
        const [sourceContents, destinationContents] = await Promise.all([
          readFile(source),
          readFile(destination),
        ]);

        if (!sourceContents.equals(destinationContents)) {
          throw new Error(`Refusing to overwrite differing declaration: ${destination}`);
        }

        await unlink(source);
        return;
      }

      await rename(source, destination);
    }),
  );
}

/**
 * Declarations are renamed from `.d.mts` to `.d.ts`, so a relative `./x.mjs` specifier inside a
 * declaration no longer finds `x.d.mts` under NodeNext. Point those specifiers at `./x.js`, which
 * resolves to `x.d.ts` (multi-entry builds such as `operations` reference shared chunks this way).
 * Only declarations change; runtime `.mjs` imports are untouched.
 */
async function rewriteDeclarationSpecifiers(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  await Promise.all(
    entries.map(async (entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) return rewriteDeclarationSpecifiers(path);
      if (!entry.isFile() || !path.endsWith(".d.ts")) return;
      const text = await readFile(path, "utf8");
      const next = text.replace(/(\bfrom\s*|\bimport\s*\(\s*)(["'])(\.{1,2}\/[^"']+)\.mjs\2/g, "$1$2$3.js$2");
      if (next !== text) await writeFile(path, next);
    }),
  );
}

if (await exists(declarationsRoot)) {
  await normalizeDirectory(declarationsRoot);
  await rewriteDeclarationSpecifiers(declarationsRoot);
}
