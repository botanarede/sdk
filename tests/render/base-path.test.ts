/**
 * Base-path releases: validation, prefixing exactly once, untouched external links, the dangling-URL self-check
 * and byte identity when unset. Synthetic fixtures only.
 */
import { describe, expect, it } from "vitest";
import {
  bindingPlansOf,
  normalizeBasePath,
  prefixCssUrls,
  prefixSrcset,
  prefixUrl,
  renderRelease,
  type RenderInput,
} from "../../src/react/render/index.js";
import { danglingEngineUrls, prefixHtmlUrls } from "../../src/render/base-path.js";
import { refreshBindings } from "../../src/render/browser/data-refresh.js";
import type { SitePayload } from "../../src/render/site-payload.js";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";
import {
  ALBUMS,
  ENGINE,
  EVENTS,
  boundDocument,
  heroDocument,
  inputFor,
  themedDocument,
  THEME_ASSETS,
} from "./render-helpers.js";

describe("normalizeBasePath", () => {
  it("normalises to start and end with /", () => {
    expect(normalizeBasePath(undefined)).toEqual({ ok: true, basePath: "/" });
    expect(normalizeBasePath("/")).toEqual({ ok: true, basePath: "/" });
    expect(normalizeBasePath("sub")).toEqual({ ok: true, basePath: "/sub/" });
    expect(normalizeBasePath("/sub")).toEqual({ ok: true, basePath: "/sub/" });
    expect(normalizeBasePath("/a/b/")).toEqual({ ok: true, basePath: "/a/b/" });
  });

  it("refuses a scheme, //, .., a query and a fragment", () => {
    for (const value of ["https://example.com/sub/", "//example.com/", "/a/../b/", "/sub/?x=1", "/sub/#top", "/a b/"])
      expect(normalizeBasePath(value).ok, value).toBe(false);
  });
});

describe("prefixUrl", () => {
  it("prefixes root-relative URLs exactly once", () => {
    expect(prefixUrl("/sub/", "/about")).toBe("/sub/about");
    expect(prefixUrl("/sub/", "/sub/about")).toBe("/sub/about");
    expect(prefixUrl("/sub/", "/")).toBe("/sub/");
    expect(prefixUrl("/", "/about")).toBe("/about");
  });

  it("leaves external, mail, phone, hash and protocol-relative links untouched", () => {
    for (const url of [
      "https://example.com/a",
      "mailto:hello@example.com",
      "tel:+5500000000000",
      "#top",
      "//example.com/a",
    ])
      expect(prefixUrl("/sub/", url)).toBe(url);
  });

  it("prefixes srcset candidates and CSS url() references", () => {
    expect(prefixSrcset("/sub/", "/a.png 1x, /b.png 2x")).toBe("/sub/a.png 1x, /sub/b.png 2x");
    expect(prefixCssUrls("/sub/", 'a{background:url("/a.png")}b{src:url(/f.woff2)}')).toBe(
      'a{background:url("/sub/a.png")}b{src:url(/sub/f.woff2)}',
    );
  });
});

function htmlOf(result: ReturnType<typeof renderRelease>, path = "/index.html"): string {
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new TextDecoder().decode(result.files.find((file) => file.path === path)!.content);
}

describe("prefixHtmlUrls", () => {
  it("prefixes srcSet candidates case-insensitively", () => {
    expect(prefixHtmlUrls("/sub/", `<img srcSet="/a.png 1x, /b.png 2x">`)).toBe(
      `<img srcSet="/sub/a.png 1x, /sub/b.png 2x">`,
    );
  });
});

describe("renderRelease with a base path", () => {
  it("prefixes the runtime, the icon, chrome links and section links exactly once", () => {
    const result = renderRelease(inputFor("tenant-a", { document: heroDocument(), basePath: "/sub/" }));
    const html = htmlOf(result);
    expect(html).toContain('src="/sub/_cms/static/runtime.');
    expect(html).toContain('href="/sub/icon.svg"');
    expect(html).not.toContain('src="/_cms/');
    expect(html).not.toContain("/sub/sub/");
    expect(html).toContain('"basePath":"/sub/"');
  });

  it("prefixes theme asset URLs in the shared theme CSS", () => {
    const result = renderRelease(
      inputFor("tenant-a", { document: themedDocument(), assets: THEME_ASSETS, basePath: "sub" }),
    );
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const css = new TextDecoder().decode(result.files.find((file) => file.path === "/_cms/theme.css")!.content);
    expect(css).toContain('url("/sub/_cms/assets/');
    expect(css).not.toContain('url("/_cms/assets/');
  });

  it("prefixes every URL kind of a page exactly once: chrome, section links, media, srcset, poster, data path, not-found", () => {
    // Hero (image src, `<source srcSet>`, section links) and a video poster come from the first page; the data-bound
    // pages add data files. All files the pages name are shipped or synthetic, none is an unshipped asset.
    const document = boundDocument();
    document.tenant.pages[0] = heroDocument().tenant.pages[0];
    const plans = bindingPlansOf(SiteDocumentSchema.parse(document));
    const keyOf = (table: string) => plans.find((plan) => plan.table === table)!.bindingKey;
    const input: RenderInput = inputFor("tenant-a", {
      document,
      basePath: "/sub/",
      data: {
        dataRevision: 5,
        publicTables: ["events", "albums"],
        bindings: { [keyOf("events")]: EVENTS, [keyOf("albums")]: ALBUMS },
      },
    });
    const result = renderRelease(input);
    const home = htmlOf(result);
    // chrome href (navigation links and the logo link)
    expect(home).toContain('href="/sub/agenda"');
    expect(home).toContain('href="/sub/photos"');
    expect(home).toContain('<a href="/sub/"');
    // section href (hero call to action, section card links)
    expect(home).toContain('href="/sub/lunch"');
    expect(home).toContain('href="/sub/menu"');
    expect(home).toContain('href="/sub/lunch#booking"');
    // image src, srcset (React writes `srcSet`) and video poster
    expect(home).toContain('src="/sub/fixtures/wide.svg"');
    expect(home).toContain('srcSet="/sub/fixtures/tall.svg"');
    expect(home).toContain('poster="/sub/fixtures/wide.svg"');
    // external, data: URLs and hash targets stay as written
    expect(home).toContain('href="https://tenant-a.example.test/"');
    expect(home).toContain('src="data:image/png;base64,');
    expect(home).not.toContain("/sub/sub/");
    // No root-relative URL attribute escapes the prefix.
    for (const page of ["/index.html", "/agenda.html", "/photos.html", "/404.html"])
      expect(htmlOf(result, page), page).not.toMatch(/\s(?:href|src|srcSet|poster)="\/(?!sub\/)[^"]*"/);
    // data-file path: the payload keeps the release-relative path, and the runtime prefixes it through the payload
    // basePath, so the browser requests it under the prefix.
    const agenda = htmlOf(result, "/agenda.html");
    const payload = JSON.parse(/id="__cms_data">([^<]*)</.exec(agenda)![1]!) as SitePayload;
    expect(payload.basePath).toBe("/sub/");
    expect(payload.bindings.length).toBeGreaterThan(0);
    for (const binding of payload.bindings) expect(binding.path).toMatch(/^\/_cms\/data\/[0-9a-f]{16}\.json$/);
    const requested: string[] = [];
    return refreshBindings(payload, () => {}, {
      read: async (path) => {
        requested.push(path);
        return null;
      },
      now: () => new Date("2026-12-09T13:00:00.000Z"),
    }).then(() => {
      expect(requested).toEqual(payload.bindings.map((binding) => `/sub${binding.path}`));
      if (!result.ok) throw new Error("render failed");
      for (const path of requested) expect(result.files.some((file) => `/sub${file.path}` === path)).toBe(true);
      // not-found page: chrome and the home link carry the prefix once, and the page ships under a prefix-free name
      const notFound = htmlOf(result, "/404.html");
      expect(notFound).toMatch(/<a[^>]*href="\/sub\/"[^>]*>Home</);
      expect(notFound).toContain('href="/sub/agenda"');
      expect(notFound).not.toContain("/sub/sub/");
    });
  });

  it("refuses an invalid base path as a render problem", () => {
    const result = renderRelease(inputFor("tenant-a", { basePath: "https://example.com/sub/" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.map((problem) => problem.code)).toContain("invalid_base_path");
  });

  it("is byte-identical when unset and when /", () => {
    const unset = renderRelease(inputFor("tenant-a"));
    const root = renderRelease(inputFor("tenant-a", { basePath: "/" }));
    if (!unset.ok || !root.ok) throw new Error("render failed");
    expect(root.files.map((file) => [file.path, file.sha256])).toEqual(
      unset.files.map((file) => [file.path, file.sha256]),
    );
    expect(htmlOf(unset)).not.toContain('"basePath"');
  });
});

describe("danglingEngineUrls", () => {
  const runtime = "/_cms/static/runtime.0123456789abcdef.js";
  const page = (urls: string) => `<html>${urls}</html>`;
  const files = new Set([runtime, "/icon.svg", "/_cms/data/0123456789abcdef.json"]);

  it("accepts engine URLs that resolve to a release file once the prefix is stripped", () => {
    const html = page(
      `<link href="/sub/icon.svg"><script src="/sub${runtime}"></script><div style="background:url('/sub${runtime}')"></div>`,
    );
    expect(danglingEngineUrls("/sub/", [html], files)).toEqual([]);
  });

  it("names a missing runtime, data file or icon under the prefix", () => {
    const html = page(
      `<script src="/sub/_cms/static/runtime.ffffffffffffffff.js"></script>` +
        `<img srcset="/sub/_cms/data/missing.json 1x, /sub/icon.svg 2x"><link href="/sub/icon.png">`,
    );
    expect(danglingEngineUrls("/sub/", [html], files)).toEqual([
      "/sub/_cms/data/missing.json",
      "/sub/_cms/static/runtime.ffffffffffffffff.js",
    ]);
  });

  it("ignores author links, external URLs and fragments or queries on a present file", () => {
    const html = page(
      `<a href="/sub/lunch">x</a><a href="https://example.com/_cms/x.js">y</a><a href="//example.com/_cms/x.js">z</a>` +
        `<script src="/sub${runtime}?v=1#a"></script>`,
    );
    expect(danglingEngineUrls("/sub/", [html], files)).toEqual([]);
  });

  it("names an unprefixed or doubly prefixed engine URL under the prefix", () => {
    const html = page(
      `<script src="${runtime}"></script><script src="/sub/sub${runtime}"></script><link href="/icon.svg">` +
        `<link href="/sub/sub/icon.svg"><a href="/lunch">x</a>`,
    );
    expect(danglingEngineUrls("/sub/", [html], files)).toEqual([
      "/_cms/static/runtime.0123456789abcdef.js",
      "/icon.svg",
      "/sub/sub/_cms/static/runtime.0123456789abcdef.js",
      "/sub/sub/icon.svg",
    ]);
  });

  it("resolves srcSet written in camel case", () => {
    const html = page(`<img srcSet="/sub/_cms/data/missing.json 1x, /sub/icon.svg 2x">`);
    expect(danglingEngineUrls("/sub/", [html], files)).toEqual(["/sub/_cms/data/missing.json"]);
  });

  it("resolves against the root when no prefix is set", () => {
    expect(
      danglingEngineUrls("/", [page(`<script src="/_cms/static/runtime.aaaaaaaaaaaaaaaa.js"></script>`)], files),
    ).toEqual(["/_cms/static/runtime.aaaaaaaaaaaaaaaa.js"]);
  });
});

describe("renderRelease self-check", () => {
  it("refuses a release whose engine files lack the icon its pages link, with dangling_url", () => {
    const result = renderRelease(
      inputFor("tenant-a", {
        basePath: "/sub/",
        engine: { ...ENGINE, files: ENGINE.files.filter((file) => file.path !== "/icon.svg") },
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.map((problem) => problem.code)).toContain("dangling_url");
      expect(result.problems.map((problem) => problem.message).join("\n")).toContain("/sub/icon.svg");
    }
  });
});
