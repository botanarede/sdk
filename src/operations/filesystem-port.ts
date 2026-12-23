/**
 * Filesystem Port — abstraction for file operations used by operations.
 *
 * Architecture: testability through stubs.
 * The operations module uses this interface for filesystem access,
 * enabling process-stub tests without real filesystem side effects.
 */

/**
 * Abstraction over filesystem operations needed by the operations module.
 * Implementations may use real fs or in-memory stubs.
 */
export interface FilesystemPort {
  /**
   * Check whether a file or directory exists at the given path.
   */
  exists(path: string): Promise<boolean>;

  /**
   * Copy a file from source to destination.
   * Creates parent directories as needed.
   * Throws if the source does not exist or copy fails.
   */
  copyFile(source: string, destination: string): Promise<void>;

  /**
   * Ensure a directory exists (creates it recursively if needed).
   */
  ensureDir(path: string): Promise<void>;

  /**
   * Read a file's contents as a UTF-8 string.
   * Throws if the file does not exist.
   */
  readFile(path: string): Promise<string>;

  /**
   * Write a string to a file (overwriting if it exists).
   * Creates parent directories as needed.
   * With `options.mode` the file has that permission mode afterwards (POSIX; an in-memory stub may ignore it).
   */
  writeFile(path: string, content: string, options?: { readonly mode?: number }): Promise<void>;

  /**
   * Delete a file. Does not throw if the file does not exist.
   */
  deleteFile(path: string): Promise<void>;

  /**
   * Read the entries of a directory.
   * Returns file/directory names (not full paths).
   * Throws if the path is not a directory or does not exist.
   */
  readDir(path: string): Promise<string[]>;
}
