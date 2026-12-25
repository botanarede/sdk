/**
 * Shared synthetic inputs of the render engine tests. Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Hex } from "../../src/render/hash.js";
import type { CspOrigins, EngineAssets, EngineFile, RenderInput } from "../../src/react/render/index.js";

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
 * Test fixture only: the CSP origins the engine had hard-coded before the platform split, same order. The
 * platform supplies its own list; the SDK source names none.
 */
export const CSP_ORIGINS_PRE_SPLIT: CspOrigins = {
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

/** Tenant A with a full hero: overlay title and tagline, arrows, three slides. */
export function heroDocument(): Record<string, any> {
  const doc = fixture("tenant-a");
  const hero = doc.tenant.pages[0].sections.find((section: { id: string }) => section.id === "hero");
  hero.props = {
    ...hero.props,
    slides: [
      { desktopImage: "/fixtures/wide.svg", mobileImage: "/fixtures/tall.svg", alt: "Synthetic slide one" },
      { desktopImage: "/fixtures/tall.svg", mobileImage: "/fixtures/wide.svg", alt: "Synthetic slide two" },
      { desktopImage: "/fixtures/wide.svg", alt: "Synthetic slide three", caption: "A synthetic caption" },
    ],
    overlay: { title: "Synthetic Venue A", tagline: "A synthetic place", ctaLabel: "Book", ctaHref: "/lunch" },
    arrows: true,
  };
  return doc;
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

/** A synthetic content-addressed asset: a `wOF2` header plus a seed for WOFF2, a few signature bytes otherwise. */
export function assetFile(ext: "woff2" | "png" | "jpg" | "webp", seed: number): EngineFile {
  const signature = ext === "woff2" ? [0x77, 0x4f, 0x46, 0x32] : [0x89, 0x50, 0x4e, 0x47];
  const content = new Uint8Array([...signature, seed, seed + 1, seed + 2, 0, 0, 0]);
  const type = { woff2: "font/woff2", png: "image/png", jpg: "image/jpeg", webp: "image/webp" }[ext];
  return { path: `/_cms/assets/${sha256Hex(content)}.${ext}`, content, type };
}

export const DISPLAY_FONT = assetFile("woff2", 1);
export const FREE_FONT = assetFile("woff2", 2);
export const BACKGROUND_IMAGE = assetFile("webp", 3);

/** Tenant A with a full synthetic theme and surfaces on two sections; pair it with {@link THEME_ASSETS}. */
export function themedDocument(): Record<string, any> {
  const doc = fixture("tenant-a");
  doc.site.colors = { ...doc.site.colors, accent2: "#cc6600", accent2Contrast: "#ffffff" };
  doc.site.theme = {
    fontFaces: [
      { family: "Display Sample", src: DISPLAY_FONT.path, weight: "400", style: "normal" },
      { family: "Free Sans", src: FREE_FONT.path, weight: "100 900" },
    ],
    fonts: {
      heading: ["Display Sample", "Free Sans", "sans-serif"],
      body: ["Free Sans", "sans-serif"],
    },
    background: {
      image: BACKGROUND_IMAGE.path,
      size: "cover",
      repeat: "no-repeat",
      attachment: "fixed",
      position: "top",
    },
    surfaces: { dark: { bg: "#111111", text: "#ffffff", textMuted: "#cccccc" }, light: { bg: "#fafafa" } },
  };
  const home = doc.tenant.pages.find((page: any) => page.route === "/");
  home.sections[0].surface = "dark";
  return doc;
}

export const THEME_ASSETS: readonly EngineFile[] = [DISPLAY_FONT, FREE_FONT, BACKGROUND_IMAGE];
