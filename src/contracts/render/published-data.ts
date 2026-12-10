/**
 * Published data file.
 *
 * `GET /_cms/data/<bindingKey>.json` is a static file on the tenant's own host, not an API route. It holds the public
 * DTOs of one public binding as of the last page or data release. The file holds the superset of the binding query
 * (everything resolved except a `"@today"` filter and the `limit` that must follow it); the hydration bundle applies
 * `deferred` in the browser with a pure evaluator.
 */
import { z } from "zod";

export const DEFERRED_OPS = ["<", "<=", ">", ">=", "==", "!="] as const;

export const PublishedDataDeferredSchema = z.object({
  where: z.object({ field: z.string().min(1), op: z.enum(DEFERRED_OPS), value: z.literal("@today") }).optional(),
  limit: z.number().int().positive().optional(),
});
export type PublishedDataDeferred = z.infer<typeof PublishedDataDeferredSchema>;

export const PublishedDataSchema = z
  .object({
    schema: z.literal(1),
    /** First 16 hex of SHA-256 over the table and the canonical superset query; no table name in the URL. */
    bindingKey: z.string().regex(/^[a-f0-9]{16}$/),
    /** Monotonic per tenant, stamped by the API. */
    dataRevision: z.number().int().nonnegative(),
    /** Identity of the configuration snapshot that authorized the projection. */
    configRevision: z.string().regex(/^[a-f0-9]{64}$/),
    generatedAt: z.string().datetime(),
    kind: z.enum(["collection", "document"]),
    /** Public DTOs only (`publishedFields`); for `document`, zero or one item. */
    items: z.array(z.record(z.string(), z.unknown())),
    deferred: PublishedDataDeferredSchema.optional(),
  })
  .passthrough();
export type PublishedData = z.infer<typeof PublishedDataSchema>;

/** Release path of a binding's data file. */
export function publishedDataPath(bindingKey: string): string {
  return `/_cms/data/${bindingKey}.json`;
}
