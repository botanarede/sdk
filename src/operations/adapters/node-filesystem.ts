/**
 * Node Filesystem — production adapter using fs/promises.
 *
 * Architecture: private adapter, not re-exported from package.
 * Provides the real implementation of FilesystemPort for production use.
 */
import {
  access,
  copyFile as fsCopyFile,
  mkdir,
  readFile,
  writeFile,
  unlink,
  readdir,
} from "node:fs/promises";
import type { FilesystemPort } from "../filesystem-port.js";

/**
 * Production FilesystemPort using Node.js fs/promises.
 */
export class NodeFilesystem implements FilesystemPort {
  async exists(path: string): Promise<boolean> {
    try {
      await access(path);
      return true;
    } catch {
      return false;
    }
  }

  async copyFile(source: string, destination: string): Promise<void> {
    await fsCopyFile(source, destination);
  }

  async ensureDir(path: string): Promise<void> {
    await mkdir(path, { recursive: true });
  }

  async readFile(path: string): Promise<string> {
    return await readFile(path, "utf-8");
  }

  async writeFile(path: string, content: string): Promise<void> {
    await writeFile(path, content, "utf-8");
  }

  async deleteFile(path: string): Promise<void> {
    try {
      await unlink(path);
    } catch {
      // Ignore if file does not exist
    }
  }

  async readDir(path: string): Promise<string[]> {
    return await readdir(path);
  }
}
