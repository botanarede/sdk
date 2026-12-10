/**
 * Node Release Output — writes a release folder atomically.
 *
 * The release is written to a sibling temp folder, then swapped in with two renames; the previous folder is removed
 * last. A failure before the swap leaves the previous folder as it was.
 */
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import type { ReleaseOutput } from "../build-types.js";

export class NodeReleaseOutput implements ReleaseOutput {
  async replace(
    outputPath: string,
    files: readonly { readonly path: string; readonly content: Uint8Array }[],
  ): Promise<void> {
    const target = resolve(outputPath);
    const temp = `${target}.tmp-${process.pid}`;
    const old = `${target}.old-${process.pid}`;
    await rm(temp, { recursive: true, force: true });
    try {
      for (const file of files) {
        const path = resolve(temp, `.${file.path}`);
        // Release paths come from the engine; refuse anything that would land outside the folder.
        if (!file.path.startsWith("/") || !path.startsWith(temp + sep))
          throw new Error(`Release path is not allowed: ${file.path}`);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, file.content);
      }
      await mkdir(temp, { recursive: true });
      await rm(old, { recursive: true, force: true });
      let hadPrevious = true;
      await rename(target, old).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
        hadPrevious = false;
      });
      try {
        await rename(temp, target);
      } catch (error) {
        if (hadPrevious) await rename(old, target);
        throw error;
      }
      if (hadPrevious) await rm(old, { recursive: true, force: true });
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
}
