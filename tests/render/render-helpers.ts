/**
 * Shared synthetic inputs of the render engine tests. Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Hex } from "../../src/render/hash.js";
import type { CspOrigins, EngineAssets, RenderInput } from "../../src/render/index.js";

export const FIXTURES = join(__dirname, "..", "fixtures", "render");

export function fixture(name: "tenant-a" | "tenant-b"): Record<string, any> {
  return JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8"));
}

const RUNTIME = new TextEncoder().encode("/* synthetic runtime */\n");

/** Synthetic engine assets: a stand-in runtime bundle under its content-hash name and the site icon. */
export const ENGINE: EngineAssets = {
  version: "0.0.0-test",
  files: [
    {
      path: `/_cms/static/runtime.${sha256Hex(RUNTIME).slice(0, 16)}.js`,
      content: RUNTIME,
      type: "text/javascript; charset=utf-8",
    },
    {
      path: "/icon.svg",
      content: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>\n'),
      type: "image/svg+xml",
    },
  ],
};

/**
 * Test fixture only: the CSP origins the engine had hard-coded up to `the pre-split engine`, same order. The
 * platform supplies its own list; the SDK source names none.
 */
export const CSP_ORIGINS_300A07E: CspOrigins = {
  script: [
    "https://www.googletagmanager.com",
    "https://www.google.com/recaptcha/",
    "https://www.gstatic.com/recaptcha/",
  ],
  connect: [
    "https://www.googletagmanager.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://content-firebaseappcheck.googleapis.com",
    "https://www.google.com/recaptcha/",
  ],
  frame: ["https://www.google.com/recaptcha/", "https://recaptcha.google.com/recaptcha/"],
};

export const CONFIG_REVISION = "c".repeat(64);
export const BUILT_AT = "2026-12-09T13:00:00.000Z";

export function inputFor(name: "tenant-a" | "tenant-b", overrides: Partial<RenderInput> = {}): RenderInput {
  return {
    document: fixture(name),
    identity: {
      tenantId: name,
      revision: 7,
      configRevision: CONFIG_REVISION,
      kind: name === "tenant-b" ? "logo-only" : "full",
    },
    builtAt: BUILT_AT,
    data: { dataRevision: 3, publicTables: [], bindings: {} },
    engine: ENGINE,
    ...overrides,
  };
}

/** Tenant A with two bound pages: upcoming events (`"@today"` filter, limit 2) and albums (no filter). */
export function boundDocument(): Record<string, any> {
  const doc = fixture("tenant-a");
  doc.tenant.pages.push(
    {
      id: "agenda",
      title: "Agenda",
      route: "/agenda",
      layoutId: "site",
      sections: [
        {
          id: "agenda-list",
          type: "EventGrid",
          props: {
            heading: "Upcoming",
            ticketLabel: "Tickets",
            locale: "en-GB",
            timeZone: "America/Sao_Paulo",
            emptyMessage: "Nothing yet",
          },
          binding: {
            type: "collection",
            path: "events",
            query: {
              where: [{ field: "date", op: ">=", value: "@today" }],
              orderBy: "date",
              orderDirection: "asc",
              limit: 2,
            },
          },
        },
      ],
    },
    {
      id: "photos",
      title: "Photos",
      route: "/photos",
      layoutId: "site",
      sections: [
        {
          id: "album-list",
          type: "AlbumGrid",
          props: { heading: "Albums", viewLabel: "View", previewLabel: "Preview" },
          binding: { type: "collection", path: "albums", query: { orderBy: "order", orderDirection: "asc" } },
        },
      ],
    },
  );
  return doc;
}

export const EVENTS = [
  { id: "e1", title: "Synthetic past evening", date: "2026-12-08" },
  { id: "e2", title: "Synthetic evening today", date: "2026-12-09" },
  { id: "e3", title: "Synthetic next evening", date: "2026-12-10" },
  { id: "e4", title: "Synthetic later evening", date: "2026-12-20" },
];
export const ALBUMS = [{ id: "a1", name: "Synthetic album", order: 1, cover: "/fixtures/wide.svg" }];
