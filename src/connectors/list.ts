import { z } from "zod";

/** Shared by every list capability. A capability may document another default; the maximum is fixed. */
export const LIST_PAGE_SIZE_DEFAULT = 50;
export const LIST_PAGE_SIZE_MAX = 100;

/** Input of a list capability. Filters are typed fields added next to these, never a filter expression. */
export const ListInputSchema = z
  .object({
    pageSize: z.number().int().min(1).optional(),
    pageToken: z.string().min(1).max(2048).optional(),
  })
  .strict();

export type ListInput = z.infer<typeof ListInputSchema>;

/** Output of a list capability. The last page has no `nextPageToken`. */
export function listOutputSchema<T extends z.ZodType>(item: T) {
  return z
    .object({
      items: z.array(item),
      nextPageToken: z.string().min(1).max(2048).optional(),
      totalSize: z.number().int().min(0).optional(),
    })
    .strict();
}

export interface ListPage<T> {
  readonly items: readonly T[];
  readonly nextPageToken?: string;
  readonly totalSize?: number;
}

/** Applies the default and lowers a `pageSize` above the maximum; the input must already satisfy `ListInputSchema`. */
export function normalizeListInput(
  input: ListInput,
  defaultPageSize: number = LIST_PAGE_SIZE_DEFAULT,
): { readonly pageSize: number; readonly pageToken?: string } {
  const pageSize = Math.min(input.pageSize ?? defaultPageSize, LIST_PAGE_SIZE_MAX);
  return input.pageToken === undefined ? { pageSize } : { pageSize, pageToken: input.pageToken };
}
