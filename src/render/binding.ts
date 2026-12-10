/**
 * Binding plans of the render engine.
 *
 * A site binding is `{ type, path, query{ where[≤1], orderBy, orderDirection, limit }, publicRead }`. The API reads
 * the binding's **superset** once per release and the engine writes it to `/_cms/data/<bindingKey>.json`. A filter whose
 * value is `"@today"` depends on the visitor's day, so it and the `limit` that must follow it are **deferred**: the
 * data file holds every row the rest of the query selects, and the pure evaluator below applies the deferred part, at
 * publish for the inlined HTML snapshot and in the browser after each data-file read.
 */
import type { DataBinding } from "../schema/tenant-config.js";
import { DEFERRED_OPS, type PublishedDataDeferred } from "../contracts/render/published-data.js";
import { canonicalJson, sha256Hex } from "./hash.js";

/** The query the API reads for a binding (no `"@today"` inside). */
export interface SupersetQuery {
  readonly where?: { readonly field: string; readonly op: string; readonly value: unknown };
  readonly orderBy?: string;
  readonly orderDirection?: "asc" | "desc";
  readonly limit?: number;
}

export interface BindingPlan {
  readonly bindingKey: string;
  readonly kind: "collection" | "document";
  /** Table name: given to the API caller only, never written into a release path or the manifest. */
  readonly table: string;
  /** Document bindings: the item id. */
  readonly itemId?: string;
  readonly query: SupersetQuery;
  readonly deferred?: PublishedDataDeferred;
}

export type BindingPlanResult =
  { readonly ok: true; readonly plan: BindingPlan } | { readonly ok: false; readonly message: string };

const TODAY = "@today";

/**
 * The plan of one binding. Fails for what the site binding grammar does not support: more than one filter, a
 * `"@today"` filter with an operator the evaluator does not have, or a document path that is not `<table>/<id>`.
 */
export function planBinding(binding: DataBinding): BindingPlanResult {
  if (binding.type === "document") {
    const parts = binding.path.split("/");
    if (parts.length !== 2 || !parts[0] || !parts[1])
      return { ok: false, message: "A document binding path must be <table>/<id>" };
    const [table, itemId] = parts as [string, string];
    const query: SupersetQuery = {};
    return {
      ok: true,
      plan: { bindingKey: keyOf("document", table, { id: itemId }), kind: "document", table, itemId, query },
    };
  }
  const filters = binding.query?.where ?? [];
  if (filters.length > 1) return { ok: false, message: "A site binding supports one filter" };
  const filter = filters[0];
  const order = {
    ...(binding.query?.orderBy !== undefined ? { orderBy: binding.query.orderBy } : {}),
    ...(binding.query?.orderDirection !== undefined ? { orderDirection: binding.query.orderDirection } : {}),
  };
  const limit = binding.query?.limit;
  if (filter && filter.value === TODAY) {
    if (!(DEFERRED_OPS as readonly string[]).includes(filter.op))
      return { ok: false, message: `"@today" supports ${DEFERRED_OPS.join(" ")}` };
    const deferred: PublishedDataDeferred = {
      where: { field: filter.field, op: filter.op as (typeof DEFERRED_OPS)[number], value: TODAY },
      ...(limit !== undefined ? { limit } : {}),
    };
    const query: SupersetQuery = order;
    return {
      ok: true,
      plan: {
        bindingKey: keyOf("collection", binding.path, query),
        kind: "collection",
        table: binding.path,
        query,
        deferred,
      },
    };
  }
  const query: SupersetQuery = {
    ...(filter ? { where: { field: filter.field, op: filter.op, value: filter.value } } : {}),
    ...order,
    ...(limit !== undefined ? { limit } : {}),
  };
  return {
    ok: true,
    plan: { bindingKey: keyOf("collection", binding.path, query), kind: "collection", table: binding.path, query },
  };
}

/**
 * `bindingKey`: the first 16 hex of SHA-256 over the kind, the table and the canonical superset query. Deterministic,
 * and it names no table, so the data file's URL reveals nothing about the tenant's storage.
 */
function keyOf(kind: "collection" | "document", table: string, query: unknown): string {
  return sha256Hex(`${kind}\n${table}\n${canonicalJson(query)}`).slice(0, 16);
}

/** `YYYY-MM-DD` of `now` in `timeZone` (the site's time zone), as the API's `"@today"` has always meant. */
export function todayIn(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function compare(left: unknown, right: string): number | null {
  if (typeof left === "string") return left < right ? -1 : left > right ? 1 : 0;
  return null;
}

/**
 * Applies the deferred part of a binding to the superset rows: the `"@today"` filter against `today` (`YYYY-MM-DD`),
 * then `limit`. Pure; row order is kept. A row whose field is not a string never matches an ordering operator and
 * matches only `!=`.
 */
export function applyDeferred<T extends Record<string, unknown>>(
  items: readonly T[],
  deferred: PublishedDataDeferred | undefined,
  today: string,
): T[] {
  let rows = [...items];
  const where = deferred?.where;
  if (where) {
    rows = rows.filter((row) => {
      const order = compare(row[where.field], today);
      switch (where.op) {
        case "==":
          return order === 0;
        case "!=":
          return order !== 0;
        case "<":
          return order !== null && order < 0;
        case "<=":
          return order !== null && order <= 0;
        case ">":
          return order !== null && order > 0;
        case ">=":
          return order !== null && order >= 0;
        default:
          return false;
      }
    });
  }
  if (deferred?.limit !== undefined) rows = rows.slice(0, deferred.limit);
  return rows;
}
