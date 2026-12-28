/**
 * `extractText`, `applyText` and `isTextOnlyDiff`. Documents are the synthetic render fixtures and the bundled
 * template.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyText,
  DEFAULT_TEXT_CATALOGUE,
  extractText,
  isTextOnlyDiff,
  keyCatalogue,
  SITE_TEXT_FIELDS,
  TextCatalogueSchema,
} from "../../src/text/entry.js";

const read = (path: string): any => JSON.parse(readFileSync(path, "utf8"));

const DOCUMENTS = {
  "tenant-a": () => read("tests/fixtures/render/tenant-a.json"),
  "tenant-b": () => read("tests/fixtures/render/tenant-b.json"),
  "hello-world": () => read("src/templates/hello-world.json"),
};

const applied = (document: any, catalogue: Record<string, string>) => {
  const result = applyText(document, catalogue);
  if (!result.ok) throw new Error(result.error);
  return result as typeof result & { document: any };
};

const edited = (edit: (document: any) => void) => {
  const document = DOCUMENTS["hello-world"]();
  edit(document);
  return document;
};

const section = (document: any, id: string) =>
  document.tenant.pages.flatMap((page: any) => page.sections).find((entry: any) => entry.id === id);

describe("text layer", () => {
  it.each(Object.entries(DOCUMENTS))("%s round-trips without touching the input", (_name, load) => {
    const document = load();
    const catalogue = extractText(document);
    expect(TextCatalogueSchema.safeParse(catalogue).success).toBe(true);
    const result = applied(document, catalogue);
    expect(result.document).toEqual(load());
    expect(result.ignored).toEqual([]);

    const tokens = applied(document, keyCatalogue(document));
    expect(document).toEqual(load());
    expect(tokens.document).not.toEqual(load());
    expect(tokens.ignored).toEqual([]);
    expect(new Set(Object.values(keyCatalogue(document))).size).toBe(Object.keys(catalogue).length);
    expect(tokens.document.site.uiText["ui.form.send"]).toBe(keyCatalogue(document)["ui.form.send"]);
  });

  it("names site, footer, page and section texts and the ui strings by stable key", () => {
    const catalogue = extractText(DOCUMENTS["hello-world"]());
    expect(catalogue["site.title"]).toBeTruthy();
    expect(catalogue["page:home/title"]).toBeTruthy();
    expect(Object.keys(catalogue).filter((key) => key.startsWith("site.nav["))).not.toHaveLength(0);
    expect(Object.keys(catalogue).filter((key) => key.startsWith("site.footer."))).not.toHaveLength(0);
    // The language switcher's name is a text only when there is a switcher.
    const ui = Object.keys(DEFAULT_TEXT_CATALOGUE).filter((key) => key !== "ui.nav.language");
    expect(Object.keys(catalogue)).toEqual(expect.arrayContaining(ui));
    expect(catalogue["ui.nav.language"]).toBeUndefined();
    expect(Object.keys(SITE_TEXT_FIELDS)).toContain("site.footer.quickLinks[].label");
  });

  it("keeps a list key when the list is reordered", () => {
    const document = DOCUMENTS["hello-world"]();
    const before = extractText(document);
    document.site.nav.reverse();
    const after = extractText(document);
    const nav = (catalogue: Record<string, string>) =>
      Object.entries(catalogue).filter(([key]) => key.startsWith("site.nav["));
    expect(Object.fromEntries(nav(after))).toEqual(Object.fromEntries(nav(before)));
  });

  it("never writes a link, an image or an unknown key", () => {
    const document = DOCUMENTS["hello-world"]();
    const result = applied(document, {
      "site.nav[%2f%].href": "https://example.test",
      "site.baseUrl": "https://example.test",
      "page:home/section:hero/slides[#0].desktopImage": "/x.png",
      "page:nope/title": "x",
    });
    expect(result.document).toEqual(DOCUMENTS["hello-world"]());
    expect(result.ignored.map((entry) => entry.reason)).toEqual(Array(4).fill("unknown-key"));
  });

  it("stores a changed ui string, reports an empty page title, and refuses a bad catalogue", () => {
    const document = DOCUMENTS["hello-world"]();
    const result = applied(document, { "ui.form.send": "Enviar", "page:home/title": "" });
    expect(result.document).toEqual({ ...document, site: { ...document.site, uiText: { "ui.form.send": "Enviar" } } });
    expect(extractText(result.document)["ui.form.send"]).toBe("Enviar");
    expect(isTextOnlyDiff(document, result.document)).toBe(true);
    expect(result.ignored.map((entry) => entry.reason)).toEqual(["empty-value"]);
    expect(applyText(document, { "site.title": 1 } as never)).toEqual({ ok: false, error: "invalid-catalogue" });
    expect(applyText(document, { nope: "x" })).toEqual({ ok: false, error: "invalid-catalogue" });
    expect(applyText({ run: () => 1 } as never, {})).toEqual({ ok: false, error: "invalid-document" });
  });

  it("renames an item group with its rows and its order, even when two names swap", () => {
    const document = DOCUMENTS["hello-world"]();
    const props = section(document, "drinks").props;
    const prefix = "page:home/section:drinks/items.groups";
    const [first, second] = [extractText(document)[`${prefix}[#0]`]!, extractText(document)[`${prefix}[#1]`]!];
    const result = applied(document, { [`${prefix}[#0]`]: second, [`${prefix}[#1]`]: first });
    const swapped = (name: string) => (name === first ? second : name === second ? first : name);
    const next = section(result.document, "drinks").props;
    const group = props.fieldMap.group;
    expect(next.items.map((row: any) => row[group])).toEqual(props.items.map((row: any) => swapped(row[group])));
    expect(next.groupOrder).toEqual(props.groupOrder.map(swapped));
  });

  it("reaches texts of sections nested in tabs and dialogs", () => {
    const document = read("tests/fixtures/render/tenant-a.json");
    document.tenant.pages[0].sections = [
      {
        id: "dialog",
        type: "SectionDialog",
        props: {
          sections: [
            {
              id: "tabs",
              type: "ContactTabs",
              props: {
                tabs: [
                  {
                    id: "one",
                    label: "One",
                    sections: [{ id: "form", type: "DeclaredForm", props: { heading: "Book" } }],
                  },
                ],
              },
            },
          ],
        },
      },
    ];
    const catalogue = extractText(document);
    const prefix = "page:home/section:dialog/sections[tabs].tabs[one]";
    expect(catalogue[`${prefix}.label`]).toBe("One");
    expect(catalogue[`${prefix}.sections[form].heading`]).toBe("Book");
    expect(applied(document, catalogue).document).toEqual(document);
  });

  it.each([
    ["a nav label", true, (d: any) => (d.site.nav[0].label = "Changed")],
    ["a section heading", true, (d: any) => (section(d, "intro").props.heading = "Changed")],
    ["a nav href", false, (d: any) => (d.site.nav[0].href = "/changed")],
    ["an added nav item", false, (d: any) => d.site.nav.push({ label: "New", href: "/new" })],
    ["a removed nav item", false, (d: any) => d.site.nav.pop()],
    ["a reordered section", false, (d: any) => d.tenant.pages[0].sections.reverse()],
    ["a theme change", false, (d: any) => (d.site.colors.accent = "#000000")],
    ["an added text prop", false, (d: any) => (section(d, "intro").props.extra = "x")],
  ])("isTextOnlyDiff: %s is %s", (_name, expected, edit) => {
    expect(isTextOnlyDiff(DOCUMENTS["hello-world"](), edited(edit))).toBe(expected);
  });
});
