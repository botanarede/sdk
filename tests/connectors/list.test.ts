import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  LIST_PAGE_SIZE_DEFAULT,
  LIST_PAGE_SIZE_MAX,
  ListInputSchema,
  listOutputSchema,
  normalizeListInput,
} from "../../src/connectors/index.js";

describe("list input", () => {
  it("uses the documented bounds", () => {
    expect(LIST_PAGE_SIZE_DEFAULT).toBe(50);
    expect(LIST_PAGE_SIZE_MAX).toBe(100);
  });

  it("applies the default page size and keeps the token", () => {
    expect(normalizeListInput({})).toEqual({ pageSize: 50 });
    expect(normalizeListInput({ pageToken: "t" })).toEqual({ pageSize: 50, pageToken: "t" });
    expect(normalizeListInput({}, 20)).toEqual({ pageSize: 20 });
  });

  it("keeps a page size up to 100 and lowers a larger one to 100", () => {
    expect(normalizeListInput({ pageSize: 1 }).pageSize).toBe(1);
    expect(normalizeListInput({ pageSize: 100 }).pageSize).toBe(100);
    expect(normalizeListInput({ pageSize: 101 }).pageSize).toBe(100);
    expect(normalizeListInput({ pageSize: 5000 }).pageSize).toBe(100);
    expect(normalizeListInput({}, 500).pageSize).toBe(100);
  });

  it.each([0, -1, 1.5, Number.NaN, "10"])("refuses a page size of %j", (pageSize) => {
    expect(ListInputSchema.safeParse({ pageSize }).success).toBe(false);
  });

  it("refuses an empty page token and an unknown key (no filter expression)", () => {
    expect(ListInputSchema.safeParse({ pageToken: "" }).success).toBe(false);
    expect(ListInputSchema.safeParse({ filter: "a = b" }).success).toBe(false);
    expect(ListInputSchema.safeParse({ pageSize: 100, pageToken: "next" }).success).toBe(true);
  });
});

describe("list output", () => {
  const schema = listOutputSchema(z.object({ id: z.string() }).strict());

  it("accepts a middle page, a last page without a token and an empty page", () => {
    expect(schema.safeParse({ items: [{ id: "a" }], nextPageToken: "n", totalSize: 3 }).success).toBe(true);
    expect(schema.safeParse({ items: [{ id: "a" }] }).success).toBe(true);
    expect(schema.safeParse({ items: [] }).success).toBe(true);
  });

  it("refuses an empty next token, a negative total, a bad item and an unknown key", () => {
    expect(schema.safeParse({ items: [], nextPageToken: "" }).success).toBe(false);
    expect(schema.safeParse({ items: [], totalSize: -1 }).success).toBe(false);
    expect(schema.safeParse({ items: [{ id: 1 }] }).success).toBe(false);
    expect(schema.safeParse({ items: [], cursor: "x" }).success).toBe(false);
  });
});
