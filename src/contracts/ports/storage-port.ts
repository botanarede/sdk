/**
 * StoragePort — provider-independent contract for binary object storage.
 *
 * Root owns this minimal Port; adapters (storage emulator/production,
 * in-memory fake) implement it. The API composes handlers against this
 * Port only, never against a provider SDK directly.
 *
 * Architecture: inward dependencies; ports only where a swap is
 * foreseen (storage is one of the six listed ports); optional dependency
 * isolation; local testability through Ports.
 */

/** The result of a successful upload: enough to reference the object again. */
export interface StoredObject {
  /** Storage-relative path the object was written to. */
  readonly path: string;
  /** Content type as stored. */
  readonly contentType: string;
  /** Size in bytes. */
  readonly size: number;
  /** A URL the object can be read back from (emulator or production). */
  readonly url: string;
}

/**
 * Provider-independent object storage contract.
 *
 * Adapters pass native provider failures across the Port boundary
 * unmodified. Contractual absence (object does not exist) is represented
 * by a `null` return from `read`.
 */
export interface StoragePort {
  /**
   * Upload `data` to `path` with `contentType`.
   * @throws Native provider errors (adapter passes them through unmodified).
   */
  upload(path: string, data: Uint8Array, contentType: string): Promise<StoredObject>;

  /**
   * Read the object at `path`, or `null` if it does not exist.
   * @throws Native provider errors (adapter passes them through unmodified).
   */
  read(path: string): Promise<Uint8Array | null>;

  /**
   * Delete the object at `path`. Deleting an object that does not exist is
   * not an error.
   * @throws Native provider errors (adapter passes them through unmodified).
   */
  delete(path: string): Promise<void>;
}
