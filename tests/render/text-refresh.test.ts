// @vitest-environment jsdom
/**
 * The published text file: the release carries exactly the extracted texts of its document, and a hydrated page that
 * reads a newer file shows what a page rendered from the new texts shows. Anything else leaves the page as it was.
 */
import { act, createElement } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PublishedTextSchema, ReleaseManifestSchema, publishedTextPath } from "../../src/contracts/render/index.js";
import { renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { SiteDocument } from "../../src/react/render/site-app.js";
import { readDataFile } from "../../src/render/browser/data-file.js";
import { refreshText } from "../../src/render/browser/text-refresh.js";
import type { SitePayload } from "../../src/render/site-payload.js";
import { SiteDocumentSchema, type SiteDocument as Doc } from "../../src/schema/site-document.js";
import { applyText, extractText } from "../../src/text/document.js";
import { fixture, inputFor } from "./render-helpers.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
})) as never;

const CONFIG = "c".repeat(64);
const pending = () => new Promise<never>(() => {});
const api = { getItems: pending, formDefinition: pending, availability: pending, submitForm: pending };

const parsed = (name: "tenant-a" | "tenant-b"): Doc => SiteDocumentSchema.parse(fixture(name));

/** Every stored text of the document, changed. `ui.*` strings have no place in a document. */
function reworded(document: Doc): Doc {
  const changed = Object.entries(extractText(document))
    .filter(([key]) => !key.startsWith("ui."))
    .map(([key, value]) => [key, `${value} (new)`] as const);
  const result = applyText(document, Object.fromEntries(changed));
  if (!result.ok || result.ignored.length > 0) throw new Error("the new texts were not all applied");
  return result.document;
}

function release(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  const read = (path: string) => new TextDecoder().decode(result.files.find((file) => file.path === path)!.content);
  return { ...result, read };
}

const textFileOf = (input: RenderInput, locale: string) =>
  JSON.parse(release(input).read(publishedTextPath(locale))) as Record<string, unknown>;

let root: Root | null = null;
const unmount = () => {
  act(() => root?.unmount());
  root = null;
};
afterEach(() => {
  unmount();
  vi.restoreAllMocks();
});

/** Loads a rendered page and hydrates it; `refresh` applies what `raw` reads as the text file. */
async function hydrate(html: string) {
  const page = new DOMParser().parseFromString(html, "text/html");
  document.replaceChild(document.importNode(page.documentElement, true), document.documentElement);
  const payload = JSON.parse(document.getElementById("__cms_data")!.textContent!) as SitePayload;
  const errors: unknown[] = [];
  let updateTexts: (next: SitePayload) => void = () => {};
  await act(async () => {
    root = hydrateRoot(
      document,
      createElement(SiteDocument, {
        lang: document.documentElement.lang,
        payload,
        api: api as never,
        onReady: (_update, texts) => (updateTexts = texts),
      }),
      { onRecoverableError: (error) => errors.push(error) },
    );
  });
  expect(errors).toEqual([]);
  const refresh = async (raw: unknown) => {
    const paths: string[] = [];
    let applied = false;
    await act(async () => {
      applied = await refreshText(payload, updateTexts, {
        read: async (path) => {
          paths.push(path);
          return raw;
        },
      });
    });
    return { applied, paths };
  };
  return { payload, refresh };
}

/** The body as the visitor sees it: DOM text and attributes, without the data and runtime scripts. */
function shownBody(): string {
  const body = document.body.cloneNode(true) as HTMLElement;
  for (const script of body.querySelectorAll("script")) script.remove();
  return body.innerHTML;
}

describe("release text file", () => {
  it.each(["tenant-a", "tenant-b"] as const)("%s carries exactly extractText of its document", (name) => {
    const input = inputFor(name);
    const locale = parsed(name).site.locale;
    const { manifest, read } = release(input);
    const path = publishedTextPath(locale);
    const file = PublishedTextSchema.parse(JSON.parse(read(path)));
    expect(file).toEqual({ locale, textRevision: 0, configRevision: CONFIG, text: extractText(parsed(name)) });
    expect(manifest.files[path]).toMatchObject({ cache: "data", type: "application/json" });
    expect(manifest.text).toEqual([{ locale, path }]);
    expect(manifest.release.textRevision).toBeUndefined();
    expect(manifest.headerRules).toContainEqual({ match: "/_cms/text/**", cache: "data", noindex: true });
  });

  it("stamps the revision on the file, the manifest and every page payload, only above 0", () => {
    const base = inputFor("tenant-a");
    const input = { ...base, data: { ...base.data, textRevision: 4 } };
    const { manifest, read } = release(input);
    expect(manifest.release.textRevision).toBe(4);
    expect(textFileOf(input, "en-GB").textRevision).toBe(4);
    for (const page of ["/index.html", "/404.html"]) {
      expect(read(page)).toContain('"textRevision":4');
      expect(release(base).read(page)).not.toContain("textRevision");
    }
  });

  it("refuses a revision that is not a non-negative integer", () => {
    for (const textRevision of [-1, 1.5]) {
      const base = inputFor("tenant-a");
      const result = renderRelease({ ...base, data: { ...base.data, textRevision } });
      expect(result.ok ? [] : result.problems.map((found) => found.code)).toEqual(["invalid_binding_data"]);
    }
  });

  it("writes no file for a locale that is not a tag", () => {
    const doc = fixture("tenant-b");
    doc.site.locale = "en_US";
    const result = renderRelease(inputFor("tenant-b", { document: doc }));
    expect(result.ok && result.manifest.text).toBeUndefined();
    expect(result.ok && result.files.some((file) => file.path.startsWith("/_cms/text/"))).toBe(false);
  });
});

describe("contracts", () => {
  const valid = { locale: "pt-BR", textRevision: 0, configRevision: CONFIG, text: { "site.title": "Title" } };

  it("parses a text file and refuses unknown keys, a negative revision and a bad locale", () => {
    expect(PublishedTextSchema.safeParse(valid).success).toBe(true);
    for (const bad of [
      { ...valid, extra: 1 },
      { ...valid, textRevision: -1 },
      { ...valid, locale: "../x" },
      { ...valid, locale: "en_US" },
      { ...valid, text: { "other.key": "x" } },
    ])
      expect(PublishedTextSchema.safeParse(bad).success).toBe(false);
    expect(publishedTextPath("pt-BR")).toBe("/_cms/text/pt-BR.json");
  });

  it("keeps an older manifest without texts valid", () => {
    const { manifest } = release(inputFor("tenant-a"));
    const { text: _text, ...older } = manifest;
    expect(ReleaseManifestSchema.safeParse(older).success).toBe(true);
    expect(ReleaseManifestSchema.safeParse(manifest).success).toBe(true);
  });
});

describe.each([
  ["tenant-a", "/index.html", "/"],
  ["tenant-a", "/menu.html", "/"],
  ["tenant-a", "/contact.html", "/"],
  ["tenant-a", "/404.html", "/"],
  ["tenant-a", "/contact.html", "/sub/"],
  ["tenant-b", "/index.html", "/"],
] as const)("parity %s %s at %s", (name, page, basePath) => {
  it("a newer text file shows what the new document renders", async () => {
    const before = parsed(name);
    const after = reworded(before);
    const locale = before.site.locale;
    const inputOf = (document: Doc, textRevision: number) => {
      const base = inputFor(name, { document, basePath });
      return { ...base, data: { ...base.data, textRevision } };
    };

    await hydrate(release(inputOf(after, 0)).read(page));
    const expected = shownBody();
    unmount();

    const { refresh } = await hydrate(release(inputOf(before, 0)).read(page));
    expect(shownBody()).not.toBe(expected);
    const { applied, paths } = await refresh(textFileOf(inputOf(after, 1), locale));
    expect(applied).toBe(true);
    expect(paths).toEqual([`${basePath}_cms/text/${locale}.json`]);
    expect(shownBody()).toBe(expected);
  });
});

describe("text refresh", () => {
  it("changes nothing for an older, equal, malformed, wrong-locale or missing file", async () => {
    const base = inputFor("tenant-a");
    const input = { ...base, data: { ...base.data, textRevision: 2 } };
    const newer = textFileOf({ ...input, document: reworded(parsed("tenant-a")) }, "en-GB");
    const { refresh } = await hydrate(release(input).read("/index.html"));
    const before = shownBody();
    for (const raw of [
      { ...newer, textRevision: 1 },
      { ...newer, textRevision: 2 },
      { ...newer, textRevision: 3, extra: true },
      { ...newer, textRevision: 3, locale: "pt-BR" },
      "not a file",
      null,
    ]) {
      expect((await refresh(raw)).applied).toBe(false);
      expect(shownBody()).toBe(before);
    }
    expect((await refresh({ ...newer, textRevision: 3 })).applied).toBe(true);
    expect(shownBody()).not.toBe(before);
  });

  it("keeps the page when the reader throws", async () => {
    const { payload } = await hydrate(release(inputFor("tenant-a")).read("/index.html"));
    const update = vi.fn();
    expect(await refreshText(payload, update, { read: () => Promise.reject(new Error("offline")) })).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it("resolves to false when applying throws on a malformed section list", async () => {
    const { payload } = await hydrate(release(inputFor("tenant-a")).read("/index.html"));
    const newer = { ...textFileOf(inputFor("tenant-a"), "en-GB"), textRevision: 1 };
    const malformed = { ...payload, plan: { ...payload.plan!, slots: null } } as unknown as SitePayload;
    const update = vi.fn();
    await expect(refreshText(malformed, update, { read: async () => newer })).resolves.toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("text file read", () => {
  it("reads only the fixed same-origin shape, with no credentials and no redirect", async () => {
    const fetched = vi.fn(async () => new Response('{"a":1}'));
    vi.stubGlobal("fetch", fetched);
    expect(await readDataFile("/sub/_cms/text/pt-BR.json")).toEqual({ a: 1 });
    expect(fetched).toHaveBeenCalledWith("/sub/_cms/text/pt-BR.json", {
      cache: "no-cache",
      credentials: "omit",
      redirect: "error",
    });
    fetched.mockClear();
    for (const path of [
      "https://other.example/_cms/text/en.json",
      "//other.example/_cms/text/en.json",
      "/_cms/text/en_US.json",
      "/_cms/text/../x.json",
      "/_cms/text/en.json?x=1",
    ])
      expect(await readDataFile(path)).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
    fetched.mockRejectedValueOnce(new TypeError("redirect"));
    expect(await readDataFile("/_cms/text/en.json")).toBeNull();
    vi.unstubAllGlobals();
  });
});
