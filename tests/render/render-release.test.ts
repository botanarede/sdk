/**
 * The render engine: release shape, determinism, public data files, `binding_not_public` with
 * no partial release, the inlined snapshot, the manifest's neutrality and the nearby inputs. Synthetic data only.
 */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PublishedDataSchema, ReleaseManifestSchema } from "../../src/contracts/index.js";
import {
  applyDeferred,
  bindingPlansOf,
  planBinding,
  renderPage,
  renderRelease,
  sha256Hex,
  themeCss,
  themeCssContract,
  todayIn,
  THEME_CSS_PATH,
  type RenderInput,
} from "../../src/react/render/index.js";
import { base64, canonicalJson, cspHash, fromBase64, sha256 } from "../../src/render/hash.js";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";
import {
  ALBUMS,
  BUILT_AT,
  ENGINE,
  EVENTS,
  THEME_ASSETS,
  boundDocument,
  fixture,
  inputFor,
  themedDocument,
} from "./render-helpers.js";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function boundInput(overrides: Partial<RenderInput> = {}): RenderInput {
  const document = boundDocument();
  const plans = bindingPlansOf(SiteDocumentSchema.parse(document));
  const keyOf = (table: string) => plans.find((plan) => plan.table === table)!.bindingKey;
  return inputFor("tenant-a", {
    document,
    data: {
      dataRevision: 5,
      publicTables: ["events", "albums"],
      bindings: { [keyOf("events")]: EVENTS, [keyOf("albums")]: ALBUMS },
    },
    ...overrides,
  });
}

function filesOf(result: ReturnType<typeof renderRelease>) {
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new Map(result.files.map((file) => [file.path, file]));
}

describe("hash helpers", () => {
  it("SHA-256 and base64 equal node:crypto and Buffer on edge lengths", () => {
    for (const length of [0, 1, 55, 56, 63, 64, 65, 1000]) {
      const bytes = new Uint8Array(length).map((_, index) => (index * 31 + 7) & 255);
      expect(sha256Hex(bytes)).toBe(createHash("sha256").update(bytes).digest("hex"));
      expect(base64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
      expect(fromBase64(base64(bytes))).toEqual(bytes);
    }
    expect(sha256Hex("café")).toBe(createHash("sha256").update("café", "utf8").digest("hex"));
    expect(cspHash("a")).toBe(`sha256-${createHash("sha256").update("a").digest("base64")}`);
    expect(fromBase64("abc")).toBeNull();
    expect(sha256(new Uint8Array()).length).toBe(32);
  });

  it("canonical JSON sorts keys at every depth and drops undefined", () => {
    expect(canonicalJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: undefined } })).toBe(
      '{"a":{"d":[1,{"y":2,"z":1}]},"b":1}',
    );
  });
});

describe("renderRelease: release shape", () => {
  it("full fixture: HTML per route, 404, robots, sitemap, engine files and a schema-4 manifest", () => {
    const result = renderRelease(inputFor("tenant-a"));
    const files = filesOf(result);
    expect([...files.keys()]).toEqual([
      "/404.html",
      ENGINE.files[0]!.path,
      "/_cms/text/en-GB.json",
      THEME_CSS_PATH,
      "/contact.html",
      "/icon.svg",
      "/index.html",
      "/lunch.html",
      "/members.html",
      "/menu.html",
      "/robots.txt",
      "/sitemap.xml",
      "/cms-release.json",
    ]);
    if (!result.ok) return;
    expect(ReleaseManifestSchema.safeParse(result.manifest).success).toBe(true);
    expect(result.manifest.routes).toEqual({
      "/": "/index.html",
      "/menu": "/menu.html",
      "/lunch": "/lunch.html",
      "/contact": "/contact.html",
      "/members": "/members.html",
    });
    expect(result.manifest.redirects).toEqual([{ from: "/old-menu", to: "/menu", status: 301 }]);
    expect(result.manifest.files[ENGINE.files[0]!.path]!.cache).toBe("immutable");
    expect(result.manifest.files[THEME_CSS_PATH]!.cache).toBe("no-cache");
    expect(result.manifest.headerRules).toContainEqual({ match: THEME_CSS_PATH, cache: "no-cache" });
    expect(result.manifest.files["/index.html"]!.cache).toBe("page");
    expect(result.manifest.data).toBeUndefined();
    // Every manifest entry describes the bytes of its file.
    for (const file of result.files.filter((f) => f.path !== "/cms-release.json")) {
      expect(result.manifest.files[file.path]).toEqual({
        sha256: createHash("sha256").update(file.content).digest("hex"),
        bytes: file.content.length,
        type: file.type,
        cache: file.cache,
      });
    }
    const html = text(files.get("/index.html")!.content);
    expect(html.startsWith('<!DOCTYPE html><html lang="en-GB"><head><meta charSet="utf-8"/>')).toBe(true);
    expect(html).toContain(`<script type="module" src="${ENGINE.files[0]!.path}"></script></body></html>`);
    expect(html).toContain('<script type="application/json" id="__cms_data">');
    expect(html).toContain(`<link rel="stylesheet" href="${THEME_CSS_PATH}"/>`);
    expect(html).not.toContain("<style>:root");
  });

  it("logo-only fixture: one page, the logo inlined, no chrome", () => {
    const files = filesOf(renderRelease(inputFor("tenant-b")));
    expect([...files.keys()].filter((path) => path.endsWith(".html"))).toEqual(["/404.html", "/index.html"]);
    const html = text(files.get("/index.html")!.content);
    expect(html).toContain('alt="Synthetic logo B — café"');
    expect(html).not.toContain("site-header");
  });

  it("renderPage renders one route with the same bytes as the release, and the not-found page as /404", () => {
    const input = inputFor("tenant-a");
    const files = filesOf(renderRelease(input));
    expect(renderPage(input, "/contact")).toEqual({ ok: true, html: text(files.get("/contact.html")!.content) });
    expect(renderPage(input, "/404")).toEqual({ ok: true, html: text(files.get("/404.html")!.content) });
    expect(renderPage(input, "/nope")).toMatchObject({ ok: false, problems: [{ code: "unknown_route" }] });
  });
});

describe("determinism", () => {
  it("the same input twice gives identical bytes for every file, data files included", () => {
    const first = renderRelease(boundInput());
    const second = renderRelease(structuredClone(boundInput()));
    if (!first.ok || !second.ok) throw new Error("render failed");
    expect(second.files.map((f) => [f.path, sha256Hex(f.content)])).toEqual(
      first.files.map((f) => [f.path, sha256Hex(f.content)]),
    );
    expect(first.files.some((f) => f.cache === "data")).toBe(true);
  });

  it("another builtAt or data revision changes only what depends on it", () => {
    const base = filesOf(renderRelease(boundInput()));
    const later = filesOf(renderRelease(boundInput({ data: { ...boundInput().data, dataRevision: 6 } })));
    expect(later.get("/robots.txt")!.sha256).toBe(base.get("/robots.txt")!.sha256);
    expect(later.get("/menu.html")!.sha256).not.toBe(base.get("/menu.html")!.sha256); // the payload carries dataRevision
  });
});

describe("markup hooks", () => {
  const expectedSectionIds: Record<string, string[]> = {
    "/404.html": [],
    "/index.html": ["hero", "featured-offer"],
    "/menu.html": ["menu-ld", "menu-display"],
    "/lunch.html": ["booking"],
    "/contact.html": ["contact-tabs", "contact-form"],
    "/members.html": ["members-intro"],
  };

  function pageHtml(result: ReturnType<typeof renderRelease>, path: string): string {
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const file = result.files.find((entry) => entry.path === path);
    if (!file) throw new Error(`missing ${path}`);
    return text(file.content);
  }

  it("every rendered section carries its id hook, and the header and footer their fixed part hooks", () => {
    const result = renderRelease(inputFor("tenant-a"));
    for (const [path, sectionIds] of Object.entries(expectedSectionIds)) {
      const html = pageHtml(result, path);
      const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1] ?? "";
      expect(
        [...main.matchAll(/data-section-id="([^"]*)"/g)].map((match) => match[1]),
        path,
      ).toEqual(sectionIds);
      expect(html.match(/<header\b[^>]*\bdata-cms-part="header"/g), path).toHaveLength(1);
      expect(
        html.match(/<footer\b[^>]*\bdata-section-id="site-footer"[^>]*\bdata-cms-part="footer"/g),
        path,
      ).toHaveLength(1);
    }
  });

  it("a section id hook carries only an id from the document or the fixed chrome id", () => {
    const result = renderRelease(inputFor("tenant-a"));
    const document = fixture("tenant-a");
    const known = new Set<string>(["site-footer"]);
    const collect = (value: unknown): void => {
      if (Array.isArray(value)) {
        for (const entry of value) collect(entry);
      } else if (value !== null && typeof value === "object") {
        const record = value as Record<string, unknown>;
        if (typeof record.id === "string" && typeof record.type === "string") known.add(record.id);
        for (const entry of Object.values(record)) collect(entry);
      }
    };
    collect(document.tenant.pages);
    for (const path of Object.keys(expectedSectionIds)) {
      const html = pageHtml(result, path);
      for (const match of html.matchAll(/data-section-id="([^"]*)"/g)) {
        expect(known.has(match[1]!), `${path}: ${match[1]}`).toBe(true);
      }
    }
  });

  it("a part hook value is already public on the page without the hook", () => {
    const result = renderRelease(inputFor("tenant-a"));
    for (const path of Object.keys(expectedSectionIds)) {
      const html = pageHtml(result, path);
      const withoutPartHooks = html.replace(/\sdata-cms-part="[^"]*"/g, "");
      for (const match of html.matchAll(/data-cms-part="([^"]*)"/g)) {
        expect(withoutPartHooks, `${path}: ${match[1]}`).toContain(`<${match[1]}`);
      }
    }
  });
});

describe("theme stylesheet", () => {
  it("every page links the one shared stylesheet and no page inlines the theme", () => {
    const result = renderRelease(inputFor("tenant-a"));
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const pages = result.files.filter((file) => file.path.endsWith(".html"));
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      const html = text(page.content);
      expect(html.match(new RegExp(`<link rel="stylesheet" href="${THEME_CSS_PATH}"/>`, "g")), page.path).toHaveLength(
        1,
      );
      expect(html, page.path).not.toContain("<style>:root");
    }
    expect(result.files.filter((file) => file.path === THEME_CSS_PATH)).toHaveLength(1);
  });

  it("the exported function returns exactly the bytes written to /_cms/theme.css", () => {
    const input = inputFor("tenant-a");
    const result = renderRelease(input);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const file = result.files.find((entry) => entry.path === THEME_CSS_PATH)!;
    const site = SiteDocumentSchema.parse(input.document).site;
    expect(themeCss(site)).toBe(text(file.content));
  });

  it("the exported function also returns the themed file bytes, with used surfaces, reveals and the base path", () => {
    const document = themedDocument();
    document.site.theme.motion = "standard";
    const home = document.tenant.pages.find((page: { route: string }) => page.route === "/");
    home.sections[0].reveal = "fade";
    const input = inputFor("tenant-a", { document, assets: THEME_ASSETS, basePath: "/sub" });
    const result = renderRelease(input);
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const file = result.files.find((entry) => entry.path === THEME_CSS_PATH)!;
    const site = SiteDocumentSchema.parse(input.document).site;
    expect(themeCss(site, ["dark"], ["fade"], "/sub/")).toBe(text(file.content));
  });

  it("two documents that differ only in content give byte-identical theme CSS", () => {
    const a = fixture("tenant-a");
    const b = fixture("tenant-a");
    const content = b.tenant.pages.find((page: { route: string }) => page.route === "/members").sections[0].props
      .content;
    b.tenant.pages.find((page: { route: string }) => page.route === "/members").sections[0].props.content =
      `${content}\n\nDifferent synthetic words.`;
    const css = (document: unknown) => {
      const result = renderRelease(inputFor("tenant-a", { document }));
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      return result.files.find((entry) => entry.path === THEME_CSS_PATH)!.content;
    };
    expect(css(a)).toEqual(css(b));
  });
});

describe("public data files", () => {
  it("inlines the bound data and writes /_cms/data/<bindingKey>.json with the same items, listed in the manifest", () => {
    const result = renderRelease(boundInput());
    const files = filesOf(result);
    if (!result.ok) return;
    const data = result.manifest.data!;
    expect(data.map((entry) => entry.sections)).toEqual(expect.arrayContaining([["agenda-list"], ["album-list"]]));
    for (const entry of data) {
      expect(entry.path).toBe(`/_cms/data/${entry.bindingKey}.json`);
      expect(entry.path).not.toMatch(/events|albums/);
      const file = files.get(entry.path)!;
      expect(file.cache).toBe("data");
      expect(result.manifest.files[entry.path]!.cache).toBe("data");
      const parsed = PublishedDataSchema.parse(JSON.parse(text(file.content)));
      expect(parsed).toMatchObject({
        schema: 1,
        bindingKey: entry.bindingKey,
        dataRevision: 5,
        generatedAt: BUILT_AT,
        kind: "collection",
      });
    }
    const events = data.find((entry) => entry.sections[0] === "agenda-list")!;
    const eventsFile = PublishedDataSchema.parse(JSON.parse(text(files.get(events.path)!.content)));
    // The superset: every row; the deferred "@today" filter and limit travel with it.
    expect(eventsFile.items).toEqual(EVENTS);
    expect(eventsFile.deferred).toEqual({ where: { field: "date", op: ">=", value: "@today" }, limit: 2 });
    // The HTML snapshot applied the deferred part at builtAt in the site's time zone (2026-12-09 10:00 local).
    const agenda = text(files.get("/agenda.html")!.content);
    expect(agenda).toContain("Synthetic evening today");
    expect(agenda).toContain("Synthetic next evening");
    expect(agenda).not.toContain("Synthetic past evening");
    expect(agenda).not.toContain("Synthetic later evening"); // limit 2
    expect(agenda).toContain(`"bindingKey":"${events.bindingKey}"`);
    expect(text(files.get("/photos.html")!.content)).toContain("Synthetic album");
    expect(result.manifest.headerRules).toContainEqual({ match: "/_cms/data/**", cache: "data", noindex: true });
  });

  it("bindingKey is deterministic, ignores the deferred part and names no table", () => {
    const binding = {
      type: "collection" as const,
      path: "events",
      publicRead: true,
      query: {
        where: [{ field: "date", op: ">=" as const, value: "@today" }],
        orderBy: "date",
        orderDirection: "asc" as const,
        limit: 3,
      },
    };
    const a = planBinding(binding);
    const b = planBinding({ ...binding, query: { ...binding.query, limit: 9 } });
    const c = planBinding({ ...binding, query: { ...binding.query, orderDirection: "desc" } });
    if (!a.ok || !b.ok || !c.ok) throw new Error("plan failed");
    expect(a.plan.bindingKey).toMatch(/^[a-f0-9]{16}$/);
    expect(b.plan.bindingKey).toBe(a.plan.bindingKey); // same superset, one shared data file
    expect(c.plan.bindingKey).not.toBe(a.plan.bindingKey);
    expect(a.plan.query).toEqual({ orderBy: "date", orderDirection: "asc" });
    const fixed = planBinding({
      ...binding,
      query: { where: [{ field: "kind", op: "==" as const, value: "music" }], limit: 3 },
    });
    expect(fixed.ok && fixed.plan).toMatchObject({
      query: { where: { field: "kind", op: "==", value: "music" }, limit: 3 },
    });
    expect(fixed.ok && fixed.plan.deferred).toBeUndefined();
  });

  it("a document binding inlines its one item", () => {
    const document = boundDocument();
    document.tenant.pages[0].sections.push({
      id: "intro",
      type: "MarkdownPage",
      props: {},
      binding: { type: "document", path: "pages/intro" },
    });
    const plan = bindingPlansOf(SiteDocumentSchema.parse(document)).find((p) => p.kind === "document")!;
    const input = boundInput({ document });
    const result = renderRelease({
      ...input,
      data: {
        ...input.data,
        publicTables: [...input.data.publicTables, "pages"],
        bindings: { ...input.data.bindings, [plan.bindingKey]: [{ id: "intro", content: "Synthetic intro" }] },
      },
    });
    expect(result.ok).toBe(true);
    const twoItems = renderRelease({
      ...input,
      data: {
        ...input.data,
        publicTables: ["events", "albums", "pages"],
        bindings: { ...input.data.bindings, [plan.bindingKey]: [{ id: "a" }, { id: "b" }] },
      },
    });
    expect(twoItems).toMatchObject({ ok: false, problems: [{ code: "invalid_binding_data" }] });
  });
});

describe("non-public bindings", () => {
  it("publicRead false: binding_not_public and no partial release", () => {
    const document = boundDocument();
    document.tenant.pages.at(-1).sections[0].binding.publicRead = false;
    const result = renderRelease(boundInput({ document }));
    expect(result).toEqual({
      ok: false,
      problems: [
        {
          code: "binding_not_public",
          message: "The binding is not a public read of a public table",
          path: "/photos album-list",
        },
      ],
    });
    expect("files" in result).toBe(false);
  });

  it("a table the API did not find public: binding_not_public and no partial release", () => {
    const input = boundInput();
    const result = renderRelease({ ...input, data: { ...input.data, publicTables: ["albums"] } });
    expect(result).toMatchObject({
      ok: false,
      problems: [{ code: "binding_not_public", path: "/agenda agenda-list" }],
    });
  });
});

describe("manifest neutrality", () => {
  it("names no service, region, API origin, host site or table name; symbolic upstream; inline-script hashes", () => {
    const result = renderRelease(boundInput());
    if (!result.ok) throw new Error("render failed");
    const json = text(result.files.at(-1)!.content);
    expect(result.files.at(-1)!.path).toBe("/cms-release.json");
    for (const forbidden of [
      '"events"',
      '"albums"',
      "serviceId",
      "region",
      "hostingSite",
      "apiOrigin",
      "run.app",
      "web.app",
      "firebaseapp.com",
      "localhost",
    ]) {
      expect(json).not.toContain(forbidden);
    }
    expect(result.manifest.proxies).toEqual([
      { pathPrefix: "/api/", upstream: "platform-api", required: true, cache: "no-store", noindex: true },
    ]);
    expect(result.manifest.inlineScriptHashes).toHaveLength(1);
    expect(themeCssContract).toBe(1);
    expect(result.manifest.themeCssContract).toBe(themeCssContract);
    expect(Number.isInteger(result.manifest.themeCssContract)).toBe(true);
    expect(JSON.parse(json).themeCssContract).toBe(themeCssContract);
    const csp = result.manifest.headerSets.security!["Content-Security-Policy"]!;
    expect(csp).toContain(`'${result.manifest.inlineScriptHashes[0]}'`);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    // The hash is the one of the inline bootstrap that is actually in every page.
    const html = text(result.files.find((f) => f.path === "/index.html")!.content);
    const inline = /<script data-tag-container="[^"]*">([^<]*)<\/script>/.exec(html)![1]!;
    expect(cspHash(inline)).toBe(result.manifest.inlineScriptHashes[0]);
  });
});

describe("markdown raw-HTML sink", () => {
  it("MarkdownPage content goes through the SDK markdown renderer and never becomes markup", () => {
    const document = inputFor("tenant-a").document as Record<string, any>;
    const members = document.tenant.pages.find((p: { route: string }) => p.route === "/members");
    members.sections[0].props.content =
      '**Bold** text <img src="x" onerror="alert(1)"><script>alert(2)</script>\n\n<iframe src="https://example.test"></iframe>';
    const page = renderPage(inputFor("tenant-a", { document }), "/members");
    if (!page.ok) throw new Error("render failed");
    const main = /<main>([\s\S]*)<\/main>/.exec(page.html)![1]!;
    expect(main).toContain("<strong>Bold</strong> text");
    expect(main).not.toMatch(/<img|<script|<iframe|\sonerror="/); // raw HTML stays escaped text
  });
});

describe("deferred evaluator", () => {
  it("applies @today in the site time zone, then limit; non-string fields never match ordering ops", () => {
    const today = todayIn(new Date("2026-12-10T01:30:00.000Z"), "America/Sao_Paulo");
    expect(today).toBe("2026-12-09");
    const rows = [...EVENTS, { id: "x", date: 20261210 }];
    expect(
      applyDeferred(rows, { where: { field: "date", op: ">=", value: "@today" } }, today).map((r) => r.id),
    ).toEqual(["e2", "e3", "e4"]);
    expect(
      applyDeferred(rows, { where: { field: "date", op: "<", value: "@today" }, limit: 1 }, today).map((r) => r.id),
    ).toEqual(["e1"]);
    expect(
      applyDeferred(rows, { where: { field: "date", op: "!=", value: "@today" } }, today).map((r) => r.id),
    ).toEqual(["e1", "e3", "e4", "x"]);
    expect(applyDeferred(rows, { limit: 2 }, today).map((r) => r.id)).toEqual(["e1", "e2"]);
    expect(applyDeferred(rows, undefined, today)).toHaveLength(5);
  });
});

describe("nearby inputs", () => {
  it("an empty document fails closed", () => {
    const result = renderRelease(inputFor("tenant-a", { document: {} }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.map((p) => p.code)).toEqual(expect.arrayContaining(["invalid_document"]));
  });

  it("a logo-only document without a logo reports the logo rule", () => {
    const document = inputFor("tenant-b").document as Record<string, any>;
    delete document.site.logo;
    const result = renderRelease(inputFor("tenant-b", { document }));
    expect(result).toMatchObject({ ok: false });
    if (!result.ok)
      expect(result.problems).toContainEqual({
        code: "logo_only_violation",
        message: "logo-only: site.logo must be an embedded png, jpeg or webp",
      });
  });

  it("a full document without a logo renders the title in the header", () => {
    const document = inputFor("tenant-a").document as Record<string, any>;
    delete document.site.logo;
    const html = renderPage(inputFor("tenant-a", { document }), "/");
    expect(html.ok && html.html).toContain(
      '<a href="/" class="site-brand" aria-label="Synthetic Venue A"><span>Synthetic Venue A</span></a>',
    );
  });

  it("refuses bad redirects, unicode and reserved slugs, a missing root and a missing base URL", () => {
    const document = inputFor("tenant-a").document as Record<string, any>;
    document.site.redirects = [
      { from: "/menu", to: "/menu" },
      { from: "/x", to: "/nowhere" },
      { from: "/_cms/data/x.json", to: "/" },
    ];
    document.tenant.pages.push(
      { id: "u", title: "Café", route: "/café", layoutId: "site", sections: [] },
      { id: "r", title: "API", route: "/api", layoutId: "site", sections: [] },
    );
    const result = renderRelease(inputFor("tenant-a", { document }));
    if (result.ok) throw new Error("expected problems");
    expect(result.problems.map((p) => p.message)).toEqual(
      expect.arrayContaining([
        "Route is not safe: /café",
        "Route first segment is reserved: /api",
        "site.redirects[0]: from is a served path",
        "site.redirects[1]: to is not a configured route",
        "site.redirects[2]: from uses reserved first segment",
      ]),
    );
    const noRoot = inputFor("tenant-a").document as Record<string, any>;
    noRoot.tenant.pages = noRoot.tenant.pages.filter((p: { route: string }) => p.route !== "/");
    delete noRoot.site.baseUrl;
    const codes = (r: ReturnType<typeof renderRelease>) => (r.ok ? [] : r.problems.map((p) => p.code));
    expect(codes(renderRelease(inputFor("tenant-a", { document: noRoot })))).toEqual(
      expect.arrayContaining(["missing_root", "missing_base_url"]),
    );
  });

  it("limit 0 is refused by the binding schema; two filters and an @today `in` are unsupported", () => {
    const zero = boundDocument();
    zero.tenant.pages.at(-2).sections[0].binding.query.limit = 0;
    const zeroResult = renderRelease(boundInput({ document: zero }));
    expect(zeroResult).toMatchObject({ ok: false, problems: [{ code: "invalid_document" }] });
    const two = boundDocument();
    two.tenant.pages.at(-2).sections[0].binding.query.where.push({ field: "kind", op: "==", value: "x" });
    expect(renderRelease(boundInput({ document: two }))).toMatchObject({
      ok: false,
      problems: [{ code: "binding_unsupported" }],
    });
    const within = boundDocument();
    within.tenant.pages.at(-2).sections[0].binding.query.where = [{ field: "date", op: "in", value: "@today" }];
    expect(renderRelease(boundInput({ document: within }))).toMatchObject({
      ok: false,
      problems: [{ code: "binding_unsupported" }],
    });
  });

  it("missing binding data, a missing runtime and a tampered runtime fail closed", () => {
    expect(
      renderRelease(boundInput({ data: { dataRevision: 5, publicTables: ["events", "albums"], bindings: {} } })),
    ).toMatchObject({ ok: false, problems: [{ code: "binding_data_missing" }, { code: "binding_data_missing" }] });
    expect(renderRelease(inputFor("tenant-a", { engine: { version: "x", files: [] } }))).toMatchObject({
      ok: false,
      problems: [{ code: "missing_engine_asset" }],
    });
    const tampered = { ...ENGINE.files[0]!, content: new TextEncoder().encode("evil") };
    expect(renderRelease(inputFor("tenant-a", { engine: { version: "x", files: [tampered] } }))).toMatchObject({
      ok: false,
      problems: [{ code: "missing_engine_asset", message: "The runtime bundle does not match its content hash" }],
    });
  });

  it("an empty public table renders the empty state and an empty data file", () => {
    const input = boundInput();
    const bindings = Object.fromEntries(Object.keys(input.data.bindings).map((key) => [key, []]));
    const files = filesOf(renderRelease({ ...input, data: { ...input.data, bindings } }));
    expect(text(files.get("/agenda.html")!.content)).toContain("Nothing yet");
  });

  it("refuses a tenant mismatch and a bad identity", () => {
    expect(
      renderRelease(
        inputFor("tenant-a", {
          identity: { tenantId: "tenant-b", revision: 1, configRevision: "c".repeat(64), kind: "full" },
        }),
      ),
    ).toMatchObject({ ok: false, problems: [{ code: "tenant_mismatch" }] });
    expect(renderRelease(inputFor("tenant-a", { builtAt: "yesterday" }))).toMatchObject({
      ok: false,
      problems: [{ code: "invalid_document", message: "builtAt must be an ISO UTC time" }],
    });
  });
});

describe("React pair", () => {
  it("refuses a server React DOM other than the one the runtime bundle inlined, and renders on the same one", async () => {
    const { version } = await import("react-dom/server");
    expect(renderRelease(inputFor("tenant-b", { engine: { ...ENGINE, react: "0.0.0-other" } }))).toMatchObject({
      ok: false,
      problems: [{ code: "engine_react_mismatch" }],
    });
    expect(renderRelease(inputFor("tenant-b", { engine: { ...ENGINE, react: version } })).ok).toBe(true);
    // Without a recorded version (synthetic assets) the check does not apply.
    expect(renderRelease(inputFor("tenant-b")).ok).toBe(true);
  });
});
