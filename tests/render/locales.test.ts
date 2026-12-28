/** Two synthetic locales: routes, head, sitemap, text files, the switcher and the schema refusals. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MenuList } from "../../src/react/components/menu-list.js";
import { localizeDocument } from "../../src/react/render/locales.js";
import { renderPage, renderRelease, type RenderReleaseResult } from "../../src/react/render/index.js";
import * as textEntry from "../../src/text/entry.js";
import { refreshText } from "../../src/render/browser/text-refresh.js";
import type { SitePayload } from "../../src/render/site-payload.js";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";
import { extractText, isTextOnlyDiff } from "../../src/text/entry.js";
import { uiText } from "../../src/text/index.js";
import { inputFor } from "./render-helpers.js";

const template = () => JSON.parse(readFileSync("src/templates/hello-world.json", "utf8"));
const CODE = "pt-BR";

function input(document: any) {
  const { identity } = inputFor("tenant-a");
  return inputFor("tenant-a", { document, identity: { ...identity, tenantId: document.tenant.tenantId } });
}

const single = (): any => {
  const document = template();
  document.site.locale = "en";
  return document;
};

/** The template with a second locale whose translation gives every key, marked so it is recognizable. */
function twoLocales(): any {
  const document = single();
  document.site.locales = [
    { code: "en", label: "English" },
    { code: "pt-br", label: "Português" },
  ];
  const parsed = SiteDocumentSchema.parse(document);
  document.translations = {
    [CODE]: Object.fromEntries(
      Object.entries(extractText(parsed))
        .filter(([key]) => !key.startsWith("site.locales[") && !key.includes("/content"))
        .map(([key, value]) => [key, key.includes("items.groups") ? `${value} PT` : `PT ${value}`]),
    ),
  };
  return document;
}

function rendered(document: unknown): Extract<RenderReleaseResult, { ok: true }> {
  const result = renderRelease(input(document));
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result;
}

const textOf = (result: Extract<RenderReleaseResult, { ok: true }>, path: string) => {
  const found = result.files.find((file) => file.path === path);
  if (!found) throw new Error(`No file ${path}`);
  return new TextDecoder().decode(found.content);
};

const payloadOf = (html: string): SitePayload =>
  JSON.parse(/<script type="application\/json" id="__cms_data">(.*?)<\/script>/s.exec(html)![1]!) as SitePayload;

const base = { sectionId: "menu", dispatch: async () => ({ ok: true }) as never };

describe("public text entry", () => {
  it("does not export the engine's override setter", () => {
    expect(Object.keys(textEntry)).not.toContain("setUiTextOverrides");
  });
});

describe("one locale", () => {
  it("renders the same bytes with a one-entry list, and no report", () => {
    const document = single();
    const listed = { ...document, site: { ...document.site, locales: [{ code: "en" }] } };
    const [plain, one] = [rendered(document), rendered(listed)];
    expect(one.files).toEqual(plain.files);
    expect(one.missingText).toBeUndefined();
    expect(textOf(plain, "/index.html")).not.toMatch(/site-languages|hreflang/i);
    expect(textOf(plain, "/sitemap.xml")).not.toContain("xhtml");
  });
});

describe("two locales", () => {
  const document = twoLocales();
  const result = rendered(document);
  const routes = template().tenant.pages.map((page: { route: string }) => page.route) as string[];
  const localized = (route: string) => (route === "/" ? `/${CODE}` : `/${CODE}${route}`);

  it("serves every page in both, with lang, reciprocal alternates and x-default", () => {
    for (const route of routes) {
      const alternates = [
        `hrefLang="en" href="https://[^"]+${route === "/" ? "/" : route}"`,
        `hrefLang="${CODE}" href="https://[^"]+${localized(route)}"`,
        `hrefLang="x-default" href="https://[^"]+${route === "/" ? "/" : route}"`,
      ];
      for (const [lang, path] of [
        ["en", result.manifest.routes[route]!],
        [CODE, result.manifest.routes[localized(route)]!],
      ]) {
        const html = textOf(result, path!);
        expect(html).toContain(`<html lang="${lang}"`);
        for (const alternate of alternates) expect(html).toMatch(new RegExp(alternate));
      }
    }
    expect(result.manifest.routes[`/${CODE}`]).toBe(`/${CODE}/index.html`);
    const sitemap = textOf(result, "/sitemap.xml");
    expect(sitemap).toContain(`/${CODE}</loc>`);
    expect(sitemap).toContain(`hreflang="x-default"`);
    expect(result.missingText).toEqual([]);
  });

  it("writes one text file per locale, equal to the texts of its document", () => {
    const parsed = SiteDocumentSchema.parse(document);
    const read = (code: string) => JSON.parse(textOf(result, `/_cms/text/${code}.json`)).text;
    expect(read("en")).toEqual(extractText(parsed));
    expect(Object.keys(read(CODE))).toEqual(Object.keys(read("en")));
    for (const [key, value] of Object.entries(document.translations[CODE])) expect(read(CODE)[key]).toBe(value);
    expect(result.manifest.text?.map((entry) => entry.locale)).toEqual(["en", CODE]);
  });

  it("shows the switcher, translated built-in strings and links into the locale", () => {
    const html = textOf(result, `/${CODE}/index.html`);
    expect(html).toMatch(/<nav aria-label="PT Language" class="site-languages">/);
    expect(html).toContain(`<a href="/${CODE}" hrefLang="${CODE}" aria-current="true">Português</a>`);
    expect(html).toContain('<a href="/" hrefLang="en">English</a>');
    expect(html).toContain(`<a href="/${CODE}" class="site-brand"`);
    const nav = payloadOf(html).chrome.nav.filter((item) => routes.includes(item.href.replace(`/${CODE}`, "") || "/"));
    expect(nav.every((item) => item.href.startsWith(`/${CODE}`))).toBe(true);
    // The override applies to that render only.
    expect(uiText("ui.nav.language")).toBe("Language");
    const preview = renderPage(input(document), `/${CODE}`);
    expect(preview.ok && preview.html).toBe(html);
  });

  it("shows the default text and reports exactly the missing key", () => {
    const partial = structuredClone(document);
    delete partial.translations[CODE]["page:home/title"];
    const report = rendered(partial);
    expect(report.missingText).toEqual([{ locale: CODE, key: "page:home/title" }]);
    expect(JSON.parse(textOf(report, `/_cms/text/${CODE}.json`)).text["page:home/title"]).toBe(
      document.tenant.pages[0].title,
    );
  });

  it("applies a newer text file to a localized page without losing its links", async () => {
    const payload = payloadOf(textOf(result, `/${CODE}/index.html`));
    const file = JSON.parse(textOf(result, `/_cms/text/${CODE}.json`));
    const text = Object.fromEntries(Object.entries(file.text).map(([key, value]) => [key, `${value}!`]));
    let next: SitePayload | undefined;
    const applied = await refreshText(payload, (value) => (next = value), {
      read: async () => ({ ...file, textRevision: 1, text }),
    });
    expect(applied).toBe(true);
    expect(next!.chrome.nav).toEqual(payload.chrome.nav.map((item) => ({ ...item, label: `${item.label}!` })));
    expect(next!.chrome.languages).toEqual(
      payload.chrome.languages!.map((entry) => ({ ...entry, label: `${entry.label}!` })),
    );
    expect(next!.chrome.uiText!["ui.nav.language"]).toBe("PT Language!");
  });

  it("counts a listed translation as text and a locale change as structure", () => {
    const before = SiteDocumentSchema.parse(document);
    const changed = structuredClone(before);
    changed.translations![CODE]!["page:home/title"] = "Outro";
    expect(isTextOnlyDiff(before, changed)).toBe(true);
    const unlisted = structuredClone(before);
    unlisted.translations!["fr"] = { "page:home/title": "Accueil" };
    expect(isTextOnlyDiff(before, unlisted)).toBe(false);
    const added = structuredClone(before);
    added.site.locales!.push({ code: "fr" });
    expect(isTextOnlyDiff(before, added)).toBe(false);
    expect(isTextOnlyDiff(added, before)).toBe(false);
  });
});

describe("formatting and menu order", () => {
  const document = single();
  document.site.locales = [{ code: "en" }, { code: "de", dir: "rtl" }];
  document.tenant.pages[0].sections = [
    {
      id: "events",
      type: "EventGrid",
      slot: "main",
      props: { items: [{ id: "e1", title: "Synthetic", date: "2027-03-09" }] },
    },
    {
      id: "menu",
      type: "MenuList",
      slot: "main",
      props: {
        currency: "EUR",
        items: [
          { id: "a", name: "Apple", price: 1.5 },
          { id: "b", name: "Bread", price: 2 },
        ],
      },
    },
  ].map((section) => ({ ...document.tenant.pages[0].sections[0], ...section }));
  document.translations = {
    de: { "page:home/section:menu/items[a].name": "Zapfel", "page:home/section:menu/items[b].name": "Brot" },
  };
  const result = rendered(document);
  const [plain, german] = [textOf(result, "/index.html"), textOf(result, "/de/index.html")];

  it("follows the page locale only outside the default locale", () => {
    expect(plain).toContain("2027-03-09");
    expect(plain).toContain("€1.50");
    expect(german).toContain("09.03.2027");
    expect(german).toContain("1,50");
  });

  it("keeps the default locale's row order when translated names sort differently", () => {
    expect(german.indexOf("Zapfel")).toBeGreaterThan(0);
    expect(german.indexOf("Zapfel")).toBeLessThan(german.indexOf("Brot"));
  });

  it("sorts bound rows of a translated page as the default page does", () => {
    // German sorts "Ö" next to "O"; Swedish sorts it after "Z".
    const rows = [
      { id: "z", name: "Zebra" },
      { id: "o", name: "Öl" },
    ];
    for (const [props, first] of [
      [{}, "Öl"],
      [{ sortLocale: "sv" }, "Zebra"],
    ] as const) {
      const source = structuredClone(document);
      source.site.locales = [{ code: "en" }, { code: "sv" }];
      source.tenant.pages[0].sections[1].props = { ...props };
      delete source.translations;
      const parsed = SiteDocumentSchema.parse(source);
      for (const view of [parsed, localizeDocument(parsed, { code: "sv" }).document]) {
        const bound = view.tenant.pages[0]!.sections[1]!.props as Record<string, unknown>;
        const html = renderToStaticMarkup(
          createElement(MenuList, { ...base, ...bound, __data: structuredClone(rows) } as never),
        );
        expect(html.indexOf(first)).toBeGreaterThan(0);
        expect(html.indexOf(first)).toBeLessThan(html.indexOf(first === "Öl" ? "Zebra" : "Öl"));
      }
    }
  });

  it("sets dir only for the locale that names one", () => {
    expect(german).toContain('<html lang="de" dir="rtl"');
    expect(plain).not.toContain(" dir=");
  });
});

describe("refusals", () => {
  const refused = (edit: (document: any) => void) => {
    const document = twoLocales();
    edit(document);
    const result = SiteDocumentSchema.safeParse(document);
    return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
  };

  it("reads a translation key in any spelling of its locale, once", () => {
    const document = twoLocales();
    const texts = document.translations[CODE];
    document.translations = { "pt-br": texts };
    expect(SiteDocumentSchema.parse(document).translations).toEqual({ [CODE]: texts });
    document.translations = { "pt-br": texts, [CODE]: texts };
    const result = SiteDocumentSchema.safeParse(document);
    expect(result.error?.issues.map((issue) => issue.message)).toContain(`Duplicate translation locale: ${CODE}`);
  });

  it.each([
    ["an invalid code", (d: any) => (d.site.locales[1].code = "not a tag"), "site.locales.1.code"],
    ["a duplicate code", (d: any) => (d.site.locales[1].code = "en"), "site.locales"],
    ["another first entry", (d: any) => (d.site.locale = "es"), "site.locales.0.code"],
    ["an unlisted translation", (d: any) => (d.translations.fr = {}), "translations.fr"],
    ["a default-locale translation", (d: any) => (d.translations.en = {}), "translations.en"],
    ["a code that is a route", (d: any) => (d.tenant.pages[1].route = "/pt-br"), "site.locales.1.code"],
    ["an unknown ui string", (d: any) => (d.site.uiText = { "ui.nope": "x" }), "site.uiText"],
  ])("refuses %s", (_name, edit, path) => {
    expect(refused(edit)).toContain(path);
  });
});
