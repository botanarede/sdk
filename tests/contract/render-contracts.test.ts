/**
 * Render contracts in `./contracts`: release manifest schema 4 (with the `data` entry and the
 * `data` cache class), the published data file, the render problem codes and the host adapter interfaces.
 */
import { describe, expect, it } from "vitest";
import {
  PUBLISH_ERROR_CODES,
  PublishedDataSchema,
  RELEASE_CACHE_CLASSES,
  RENDER_PROBLEM_CODES,
  ReleaseManifestSchema,
  publishedDataPath,
} from "../../src/contracts/index.js";

const HEX64 = "a".repeat(64);

function manifest(overrides: Record<string, unknown> = {}) {
  return {
    schema: 4,
    themeCssContract: 1,
    release: {
      id: HEX64,
      tenantId: "tenant-a",
      revision: 3,
      configRevision: HEX64,
      engineVersion: "0.0.0",
      kind: "full",
      builtAt: "2026-12-09T10:00:00.000Z",
      dataRevision: 1,
    },
    site: { origin: "https://tenant-a.example.test" },
    files: { "/index.html": { sha256: HEX64, bytes: 10, type: "text/html; charset=utf-8", cache: "page" } },
    routes: { "/": "/index.html" },
    notFound: "/404.html",
    urlStyle: { cleanUrls: true, trailingSlash: false },
    redirects: [{ from: "/old", to: "/", status: 301 }],
    headerSets: { security: { "X-Frame-Options": "DENY" } },
    headerRules: [
      { match: "/**", set: "security" },
      { match: "/_cms/data/**", cache: "data", noindex: true },
    ],
    proxies: [{ pathPrefix: "/api/", upstream: "platform-api", required: true, cache: "no-store", noindex: true }],
    requires: ["headers", "redirects", "proxy", "cleanUrls", "notFound"],
    inlineScriptHashes: ["sha256-AAAA"],
    data: [{ bindingKey: "0123456789abcdef", path: "/_cms/data/0123456789abcdef.json", sections: ["events"] }],
    ...overrides,
  };
}

describe("ReleaseManifestSchema (schema 4)", () => {
  it("accepts a manifest with a data entry and the data cache class", () => {
    expect(ReleaseManifestSchema.safeParse(manifest()).success).toBe(true);
    expect(RELEASE_CACHE_CLASSES).toContain("data");
  });

  it("refuses another schema, a URL as upstream and a data path that names a table", () => {
    expect(ReleaseManifestSchema.safeParse(manifest({ schema: 3 })).success).toBe(false);
    expect(ReleaseManifestSchema.safeParse(manifest({ themeCssContract: 1.5 })).success).toBe(false);
    expect(ReleaseManifestSchema.safeParse(manifest({ themeCssContract: 0 })).success).toBe(false);
    expect(ReleaseManifestSchema.safeParse(manifest({ themeCssContract: undefined })).success).toBe(false);
    const proxied = manifest({
      proxies: [
        { pathPrefix: "/api/", upstream: "https://api.example.test", required: true, cache: "no-store", noindex: true },
      ],
    });
    expect(ReleaseManifestSchema.safeParse(proxied).success).toBe(false);
    const named = manifest({
      data: [{ bindingKey: "0123456789abcdef", path: "/_cms/data/events.json", sections: ["events"] }],
    });
    expect(ReleaseManifestSchema.safeParse(named).success).toBe(false);
  });
});

describe("PublishedDataSchema", () => {
  const file = {
    schema: 1,
    bindingKey: "0123456789abcdef",
    dataRevision: 2,
    configRevision: HEX64,
    generatedAt: "2026-12-09T10:00:00.000Z",
    kind: "collection",
    items: [{ id: "a", title: "Synthetic" }],
    deferred: { where: { field: "date", op: ">=", value: "@today" }, limit: 3 },
  };

  it("accepts a collection file with a deferred @today filter and limit", () => {
    expect(PublishedDataSchema.safeParse(file).success).toBe(true);
    expect(publishedDataPath(file.bindingKey)).toBe("/_cms/data/0123456789abcdef.json");
  });

  it("refuses a deferred filter whose value is not @today and a key that is not 16 hex", () => {
    expect(
      PublishedDataSchema.safeParse({ ...file, deferred: { where: { field: "date", op: ">=", value: "2026-01-01" } } })
        .success,
    ).toBe(false);
    expect(PublishedDataSchema.safeParse({ ...file, bindingKey: "events" }).success).toBe(false);
  });
});

describe("error codes", () => {
  it("are snake_case and include binding_not_public", () => {
    for (const code of [...RENDER_PROBLEM_CODES, ...PUBLISH_ERROR_CODES]) expect(code).toMatch(/^[a-z]+(?:_[a-z]+)*$/);
    expect(RENDER_PROBLEM_CODES).toContain("binding_not_public");
  });
});
