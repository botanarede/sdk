/** Every annotated site text names a path that exists in the site, page or footer schema. */
import { describe, expect, it } from "vitest";
import { SiteFooterContract } from "../../src/registry/contracts/site-footer.js";
import { SITE_TEXT_FIELDS } from "../../src/registry/site-fields.js";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";

/** The schema under optional, default and refinement wrappers. */
function inner(schema: any): any {
  let current = schema;
  while (current?.def && ["optional", "default", "nullable", "readonly", "pipe"].includes(current.def.type))
    current = current.def.type === "pipe" ? current.def.out : current.def.innerType;
  return current;
}

function exists(schema: any, parts: readonly string[]): boolean {
  let current = inner(schema);
  for (const part of parts) {
    const name = part.replace(/\[\]$/, "");
    current = inner(current?.shape?.[name]);
    if (part.endsWith("[]")) current = inner(current?.element);
    if (!current) return false;
  }
  return true;
}

describe("site text fields", () => {
  it.each(Object.keys(SITE_TEXT_FIELDS))("%s exists in its schema", (path) => {
    // The footer is an open record in the document schema; its contract's config schema is its shape.
    const footer = path.startsWith("site.footer.");
    const schema = footer ? SiteFooterContract.configSchema : SiteDocumentSchema;
    expect(exists(schema, (footer ? path.slice("site.footer.".length) : path).split("."))).toBe(true);
  });

  it("notices a path that does not exist", () => {
    expect(exists(SiteDocumentSchema, ["site", "nope"])).toBe(false);
  });
});
