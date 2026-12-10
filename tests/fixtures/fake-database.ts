/**
 * In-memory DatabasePort fake for tests.
 *
 * Backs paths with a Map, mirroring a document store's document/collection
 * semantics closely enough for unit tests: `getDocument` returns null for
 * a missing doc; `queryCollection` returns all documents whose path is a
 * direct child of the given collection path; `writeDocument` overwrites;
 * `deleteDocument` removes the entry.
 */
import type {
  CollectionQuery,
  CollectionResult,
  DatabasePort,
  DatabaseDocumentTransaction,
  DocumentResult,
} from "../../src/contracts/ports/database-port.js";

export class FakeDatabase implements DatabasePort {
  readonly #docs = new Map<string, Record<string, unknown>>();
  readonly #versions = new Map<string, number>();

  // Test controls run before commit; staged writes remain invisible to readers.
  beforeTransactionCommit?: () => void | Promise<void>;
  validateTransactionWrite?: (path: string, data: DocumentResult) => void;

  async runDocumentTransaction<T>(work: (transaction: DatabaseDocumentTransaction) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const reads = new Map<string, { version: number | undefined; data: DocumentResult }>();
      const writes = new Map<string, DocumentResult>();
      const stage = (path: string, data: DocumentResult) => {
        this.validateTransactionWrite?.(path, data);
        writes.set(path, data === null ? null : { ...data });
      };
      const result = await work({
        getDocument: async (path) => {
          if (writes.size) throw new Error("transaction read after write");
          const earlier = reads.get(path);
          if (earlier) return earlier.data;
          const version = this.#versions.get(path);
          const data = await this.getDocument(path);
          reads.set(path, { version, data });
          return data;
        },
        writeDocument: async (path, data) => stage(path, data),
        deleteDocument: async (path) => stage(path, null),
      });
      await this.beforeTransactionCommit?.();
      if ([...reads].some(([path, original]) => this.#versions.get(path) !== original.version)) continue;
      for (const [path, data] of writes) this.#apply(path, data);
      return result;
    }
    throw new Error("transaction retries exhausted");
  }

  async getDocument(path: string): Promise<DocumentResult> {
    const doc = this.#docs.get(path);
    return doc === undefined ? null : { ...doc };
  }

  async queryCollection(path: string, query?: CollectionQuery): Promise<CollectionResult> {
    const prefix = `${path}/`;
    let results = [...this.#docs.entries()]
      .filter(([key]) => key.startsWith(prefix) && !key.slice(prefix.length).includes("/"))
      .map(([key, value]): Record<string, unknown> => ({ ...value, id: key.slice(prefix.length) }));

    if (query?.where) {
      for (const filter of query.where) {
        results = results.filter((doc) => matchesFilter(doc[filter.field], filter.op, filter.value));
      }
    }
    if (query?.orderBy) {
      const field = query.orderBy;
      const direction = query.orderDirection === "desc" ? -1 : 1;
      results = [...results].sort((a, b) => compare(a[field], b[field]) * direction);
    }
    if (query?.limit !== undefined) {
      results = results.slice(0, query.limit);
    }
    return results;
  }

  async writeDocument(path: string, data: Record<string, unknown>): Promise<void> {
    this.#apply(path, data);
  }

  async deleteDocument(path: string): Promise<void> {
    this.#apply(path, null);
  }

  /** Test helper: seed a document directly, bypassing writeDocument. */
  seed(path: string, data: Record<string, unknown>): void {
    this.#apply(path, data);
  }

  #apply(path: string, data: DocumentResult): void {
    this.#versions.set(path, (this.#versions.get(path) ?? 0) + 1);
    if (data === null) this.#docs.delete(path);
    else this.#docs.set(path, { ...data });
  }

  /** Test helper: read the raw stored map for assertions. */
  snapshot(): ReadonlyMap<string, Record<string, unknown>> {
    return new Map(this.#docs);
  }
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  // Native timestamps compare by instant, like a real database.
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  return String(a).localeCompare(String(b));
}

function matchesFilter(value: unknown, op: string, target: unknown): boolean {
  if (value instanceof Date && target instanceof Date && (op === "==" || op === "!=")) {
    return (value.getTime() === target.getTime()) === (op === "==");
  }
  switch (op) {
    case "==":
      return value === target;
    case "!=":
      return value !== target;
    case "<":
      return compare(value, target) < 0;
    case "<=":
      return compare(value, target) <= 0;
    case ">":
      return compare(value, target) > 0;
    case ">=":
      return compare(value, target) >= 0;
    case "in":
      return Array.isArray(target) && target.includes(value);
    case "not-in":
      return Array.isArray(target) && !target.includes(value);
    case "array-contains":
      return Array.isArray(value) && value.includes(target);
    default:
      return false;
  }
}
