/**
 * Periodic reports — read-only documents a tenant's admin shows.
 *
 * A report is plain data produced outside the SDK (an analytics export, a
 * scheduled job, an agent). It is stored in the tenant's reports table with
 * the period as its id, and the admin renders it generically: each section
 * is a table (`rows`), a key/value list (`fields`) or a paragraph (`text`).
 * Nothing here knows which metrics a business tracks.
 */
import { z } from "zod";

const CellSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const ReportSectionSchema = z
  .object({
    title: z.string().min(1),
    description: z.string().min(1).optional(),
    rows: z.array(z.record(z.string(), CellSchema)).optional(),
    fields: z.record(z.string(), CellSchema).optional(),
    text: z.string().optional(),
  })
  .refine((section) => section.rows !== undefined || section.fields !== undefined || section.text !== undefined, {
    message: "A report section needs rows, fields or text",
  });

export type ReportSection = z.infer<typeof ReportSectionSchema>;

export const ReportSchema = z.object({
  /** ISO week, e.g. `2026-W39`; also the item id. */
  week: z.string().regex(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/, "Week must look like 2026-W39"),
  title: z.string().min(1),
  generatedAt: z.string().optional(),
  sections: z.array(ReportSectionSchema).min(1),
});

export type Report = z.infer<typeof ReportSchema>;

/** Where a tenant keeps its reports; absent means the tenant has none. */
export const ReportsConfigSchema = z.object({
  table: z.string().min(1),
  label: z.string().min(1).default("Reports"),
});

export type ReportsConfig = z.infer<typeof ReportsConfigSchema>;
