/**
 * DatabasePort — provider-independent contract for document/collection persistence.
 *
 * Root owns this minimal Port. Adapters (a document store, in-memory) implement it.
 * Framework-independent services consume only this contract.
 *
 * Architecture: inward dependencies, SDK-owned data Ports,
 * optional dependency isolation, local testability through Ports.
 */

// ---------------------------------------------------------------------------
// Query Types
// ---------------------------------------------------------------------------

/**
 * Supported document-store query operators.
 */
export type QueryOperator =
  | "=="
  | "!="
  | "<"
  | "<="
  | ">"
  | ">="
  | "in"
  | "not-in"
  | "array-contains";

/**
 * A single where-clause filter.
 */
export interface QueryFilter {
  readonly field: string;
  readonly op: QueryOperator;
  readonly value: unknown;
}

/**
 * Query parameters for collection operations.
 */
export interface CollectionQuery {
  readonly limit?: number;
  readonly orderBy?: string;
  readonly orderDirection?: "asc" | "desc";
  readonly where?: readonly QueryFilter[];
}

// ---------------------------------------------------------------------------
// Port Results
// ---------------------------------------------------------------------------

/**
 * A document result from the Database Port.
 * `null` means the document does not exist (contractual absence).
 */
export type DocumentResult = Record<string, unknown> | null;

/**
 * A collection result: an ordered array of document records. Each record
 * carries its document id as `id` (the stored `id` field, if any, is
 * overridden), so callers can address an item they listed.
 */
export type CollectionResult = readonly Record<string, unknown>[];

// ---------------------------------------------------------------------------
// Database Port Interface
// ---------------------------------------------------------------------------

/**
 * Provider-independent database operations contract.
 *
 * Adapters pass native provider failures across the Port boundary unmodified.
 * The binding service wraps them as BindingResolutionError.
 *
 * Contractual absence (document does not exist) is represented by `null` return.
 */
export interface DatabasePort {
  /**
   * Optional serializable, atomic capability over documents in this database.
   * The callback may run more than once: no external I/O or other side effects.
   * Read all documents before the first write; an aborted attempt commits none.
   */
  runDocumentTransaction?<T>(work: (transaction: DatabaseDocumentTransaction) => Promise<T>): Promise<T>;

  /**
   * Retrieve a single document by path.
   * @param path - Document path (e.g. "tenants/abc/menus/lunch")
   * @returns The document data or null if it does not exist.
   * @throws Native provider errors (adapter passes them through unmodified).
   */
  getDocument(path: string): Promise<DocumentResult>;

  /**
   * Query a collection with optional filters, ordering, and limit.
   * @param path - Collection path (e.g. "tenants/abc/events")
   * @param query - Optional query parameters.
   * @returns Ordered array of document records.
   * @throws Native provider errors (adapter passes them through unmodified).
   */
  queryCollection(path: string, query?: CollectionQuery): Promise<CollectionResult>;

  /**
   * Write (create or overwrite) a document at the specified path.
   * @param path - Document path.
   * @param data - Document data to write.
   * @throws Native provider errors (adapter passes them through unmodified).
   */
  writeDocument(path: string, data: Record<string, unknown>): Promise<void>;

  /**
   * Delete the document at the specified path. Deleting a document that
   * does not exist is not an error.
   * @param path - Document path.
   * @throws Native provider errors (adapter passes them through unmodified).
   */
  deleteDocument(path: string): Promise<void>;
}

export type DatabaseDocumentTransaction = Pick<DatabasePort, "getDocument" | "writeDocument" | "deleteDocument">;
