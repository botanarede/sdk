// @vitest-environment jsdom
/**
 * The browser runtime: the engine's HTML hydrates with the same tree and no mismatch, the bound
 * sections refresh only from a newer (or same-revision, new-day) data file of the same binding, any read or parse
 * failure keeps the inlined snapshot, and the data-file read is same-origin with no credentials and no tenant header.
 */
import { act, createElement } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bindingPlansOf, renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { SiteDocument } from "../../src/react/render/site-app.js";
import type { SectionData, SitePayload } from "../../src/render/site-payload.js";
import { refreshBindings } from "../../src/render/browser/data-refresh.js";
import { readDataFile } from "../../src/render/browser/data-file.js";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";
import { ALBUMS, EVENTS, THEME_ASSETS, boundDocument, inputFor, themedDocument } from "./render-helpers.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function boundInput(): RenderInput {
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
  });
}

function pageOf(input: RenderInput, path: string): string {
  const result = renderRelease(input);
  if (!result.ok) throw new Error("render failed");
  return new TextDecoder().decode(result.files.find((file) => file.path === path)!.content);
}

function load(html: string): SitePayload {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.replaceChild(document.importNode(parsed.documentElement, true), document.documentElement);
  return JSON.parse(document.getElementById("__cms_data")!.textContent!) as SitePayload;
}

const pending = () => new Promise<never>(() => {});
const api = {
  getItems: vi.fn(pending),
  formDefinition: vi.fn(pending),
  availability: vi.fn(pending),
  submitForm: vi.fn(pending),
};
// jsdom has no matchMedia; the hero carousel reads the reduced-motion preference after mount.
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
})) as never;
const mainText = () => document.querySelector("main")!.textContent!;
let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.restoreAllMocks();
});

async function hydrate(payload: SitePayload) {
  const errors: unknown[] = [];
  const consoleError = vi.spyOn(console, "error").mockImplementation((...args) => errors.push(args));
  let update: ((data: SectionData) => void) | null = null;
  await act(async () => {
    root = hydrateRoot(
      document,
      createElement(SiteDocument, {
        lang: document.documentElement.lang,
        payload,
        api: api as never,
        onReady: (u) => (update = u),
      }),
      { onRecoverableError: (error) => errors.push(error) },
    );
  });
  consoleError.mockRestore();
  return { errors, update: update as unknown as (data: SectionData) => void };
}

describe("hydration", () => {
  for (const [name, path] of [
    ["tenant-a", "/agenda.html"],
    ["tenant-a", "/contact.html"],
    ["tenant-a", "/404.html"],
    ["tenant-b", "/index.html"],
  ] as const) {
    it(`${name} ${path} hydrates with no mismatch and keeps the server text`, async () => {
      const input = name === "tenant-a" ? boundInput() : inputFor("tenant-b");
      const payload = load(pageOf(input, path));
      const before = document.body.textContent;
      const { errors } = await hydrate(payload);
      expect(errors).toEqual([]);
      expect(document.body.textContent).toBe(before);
      expect(api.getItems).not.toHaveBeenCalled();
      expect(api.submitForm).not.toHaveBeenCalled();
    });
  }

  it("a section with a surface hydrates inside its data-cms-surface wrapper with no mismatch", async () => {
    const input = inputFor("tenant-a", { document: themedDocument(), assets: THEME_ASSETS });
    const payload = load(pageOf(input, "/index.html"));
    const before = document.body.innerHTML;
    expect(document.querySelectorAll('div[data-cms-surface="dark"]')).toHaveLength(1);
    const { errors } = await hydrate(payload);
    expect(errors).toEqual([]);
    expect(document.querySelectorAll('div[data-cms-surface="dark"]')).toHaveLength(1);
    // The carousel adds its pause button after hydration; everything else is the server markup.
    expect(
      document.body.innerHTML.replace(/<button type="button" aria-label="Pause slides"[\s\S]*?<\/button>/, ""),
    ).toBe(before);
  });

  it("the menu button opens the sheet after hydration (the chrome is interactive)", async () => {
    const payload = load(pageOf(inputFor("tenant-a"), "/index.html"));
    await hydrate(payload);
    const button = document.querySelector<HTMLButtonElement>(".site-menu-button")!;
    await act(async () => button.click());
    expect(document.querySelector(".site-sheet")?.textContent).toContain("Book now");
  });
});

function fileFor(payload: SitePayload, overrides: Record<string, unknown> = {}) {
  const binding = payload.bindings.find((b) => b.sections.includes("agenda-list"))!;
  return {
    binding,
    file: {
      schema: 1,
      bindingKey: binding.bindingKey,
      dataRevision: payload.dataRevision + 1,
      configRevision: "c".repeat(64),
      generatedAt: "2026-12-09T14:00:00.000Z",
      kind: "collection",
      items: [...EVENTS, { id: "e5", title: "Synthetic added evening", date: "2026-12-11" }],
      deferred: binding.deferred,
      ...overrides,
    },
  };
}

describe("data refresh", () => {
  const now = () => new Date("2026-12-09T15:00:00.000Z"); // same day as the snapshot in the site's time zone

  it("re-renders a bound section for a newer dataRevision, with the deferred filter and limit applied", async () => {
    const payload = load(pageOf(boundInput(), "/agenda.html"));
    const { update } = await hydrate(payload);
    const { file } = fileFor(payload, {
      items: [{ id: "e9", title: "Synthetic replaced evening", date: "2026-12-12" }, ...EVENTS],
    });
    let applied = 0;
    await act(async () => {
      applied = await refreshBindings(payload, update, {
        read: async (p) => (p.includes(file.bindingKey) ? file : null),
        now,
      });
    });
    expect(applied).toBe(1);
    const text = mainText();
    expect(text).toContain("Synthetic replaced evening");
    expect(text).toContain("Synthetic evening today");
    expect(text).not.toContain("Synthetic next evening"); // limit 2 after the filter
  });

  it("keeps the snapshot for an older or equal revision on the same day, another key, bad JSON, a failed read", async () => {
    const payload = load(pageOf(boundInput(), "/agenda.html"));
    const { update } = await hydrate(payload);
    const before = document.body.textContent;
    const reads: Array<() => unknown> = [
      () => fileFor(payload, { dataRevision: payload.dataRevision - 1, items: [] }).file,
      () => fileFor(payload, { dataRevision: payload.dataRevision, items: [] }).file,
      () => fileFor(payload, { bindingKey: "0".repeat(16), items: [] }).file,
      () => ({ schema: 2 }),
      () => "not json",
      () => {
        throw new Error("offline");
      },
      () => null,
    ];
    for (const read of reads) {
      let applied = -1;
      await act(async () => {
        applied = await refreshBindings(payload, update, { read: async () => read(), now });
      });
      expect(applied).toBe(0);
      expect(document.body.textContent).toBe(before);
    }
  });

  it("re-applies @today to a same-revision file when the visitor's day is later than the snapshot day", async () => {
    const payload = load(pageOf(boundInput(), "/agenda.html"));
    const { update } = await hydrate(payload);
    const { file } = fileFor(payload, { dataRevision: payload.dataRevision, items: EVENTS });
    await act(async () => {
      await refreshBindings(payload, update, {
        read: async () => file,
        now: () => new Date("2026-12-11T15:00:00.000Z"),
      });
    });
    const text = mainText();
    expect(text).not.toContain("Synthetic evening today");
    expect(text).toContain("Synthetic later evening");
  });

  it("reads only same-origin data paths, with no credentials, no tenant header and no redirect", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await readDataFile("/_cms/data/0123456789abcdef.json")).toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledWith("/_cms/data/0123456789abcdef.json", {
      cache: "no-cache",
      credentials: "omit",
      redirect: "error",
    });
    expect(await readDataFile("https://elsewhere.example.test/_cms/data/0123456789abcdef.json")).toBeNull();
    expect(await readDataFile("/api/tables/get-items")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockImplementationOnce(async () => new Response("x", { status: 404 }));
    expect(await readDataFile("/_cms/data/0123456789abcdef.json")).toBeNull();
    fetchMock.mockImplementationOnce(async () => {
      throw new TypeError("network");
    });
    expect(await readDataFile("/_cms/data/0123456789abcdef.json")).toBeNull();
    vi.unstubAllGlobals();
  });
});
