/**
 * Collection declarations — the tenant's editable content types.
 *
 * A collection is one DynamicTable the tenant manages in the admin (an
 * agenda, albums, a product list, a team page…). It is declared ONCE in the
 * tenant schema with the same field shape a form uses, so the admin editor,
 * the server-side write validation and a later agent tool projection all read
 * the same declaration — no screen is hard-coded per business type.
 */
import { z } from "zod";
import { InputSchemaSchema } from "./declarations.js";

export const CollectionSchema = z.object({
  /** Label shown in the admin navigation. */
  label: z.string().min(1, "Collection label must not be empty"),
  /** Human/agent-readable purpose of the collection. */
  description: z.string().min(1, "Collection description must not be empty"),
  /** Item fields, in editor order (same shape as a form's `input`). */
  input: InputSchemaSchema,
  /** Field shown as the item title in lists (default `title`). */
  titleField: z.string().min(1).optional(),
  /** Field the list is sorted by, descending when it is a date (default: none). */
  sortField: z.string().min(1).optional(),
  /** Items can be archived (hidden publicly) instead of deleted. */
  archivable: z.boolean().default(false),
  /**
   * Fields an anonymous caller may see, separate
   * from the editor schema: editing a field never publishes it. Absent or
   * empty publishes nothing. No default, so records without the key keep
   * their configuration revision. Unknown or duplicate entries
   * are refused when a configuration is written, never when one is resolved.
   */
  publicFields: z.array(z.string().min(1)).optional(),
  /**
   * Child collections of this table's items that members may read through
   * `get-item-child-by-id`. Children are denied by default.
   */
  childTables: z.array(z.string().min(1)).optional(),
  /** Numeric field holding a manual order the editor can change (e.g. `order`). */
  orderField: z.string().min(1).optional(),
  /**
   * Fixed items (item id → label), e.g. the text blocks of the site pages.
   * The editor edits exactly these items; the API refuses writes to any
   * other id and refuses deletes, so the site's bindings never break.
   */
  items: z.record(z.string().min(1), z.string().min(1)).optional(),
  /**
   * Fill fields from a ticketing-provider link. `map` names, per
   * collection field, the provider event field that fills it.
   */
  autofill: z
    .object({
      linkField: z.string().min(1),
      map: z.record(z.string().min(1), z.enum(["title", "description", "imageUrl", "date", "time", "location"])),
    })
    .optional(),
});

export type Collection = z.infer<typeof CollectionSchema>;

/** A tenant's collections, keyed by the physical table name. */
export const CollectionSetSchema = z.record(z.string().min(1), CollectionSchema);
export type CollectionSet = z.infer<typeof CollectionSetSchema>;
