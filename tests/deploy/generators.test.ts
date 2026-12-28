/**
 * Tests for pure deploy generators: generateHeadersFile, generateRedirectsFile,
 * generateGitHubPagesArtifact, and computeDeployPlan.
 *
 * Uses synthetic data only. No real tenant names, no host/endpoint/account/platform details.
 */
import { describe, expect, it } from "vitest";
import type { ReleaseManifest } from "../../src/contracts/index.js";
import {
  computeDeployPlan,
  generateGitHubPagesArtifact,
  generateHeadersFile,
  generateRedirectsFile,
  githubPagesAdapter,
} from "../../src/deploy/index.js";

const HEX64 = "a".repeat(64);

function manifest(overrides: Record<string, unknown> = {}): ReleaseManifest {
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
    redirects: [],
    headerSets: {},
    headerRules: [],
    proxies: [],
    requires: [],
    inlineScriptHashes: [],
    ...overrides,
  } as ReleaseManifest;
}

// -----------------------------------------------------------------------------
// generateHeadersFile
// -----------------------------------------------------------------------------

describe("generateHeadersFile", () => {
  it("produces byte-for-byte golden output with named-set, data-cache with noindex, and immutable-cache rules", () => {
    const m = manifest({
      headerSets: {
        security: { "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff" },
      },
      headerRules: [
        { match: "/**", set: "security" },
        { match: "/_cms/data/**", cache: "data", noindex: true },
        { match: "/_cms/assets/**", cache: "immutable" },
      ],
    });

    const expected = [
      "/**",
      "  X-Frame-Options: DENY",
      "  X-Content-Type-Options: nosniff",
      "/_cms/data/**",
      "  Cache-Control: public, max-age=60",
      "  X-Robots-Tag: noindex",
      "/_cms/assets/**",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
    ].join("\n");

    expect(generateHeadersFile(m)).toBe(expected);
  });

  it("returns undefined when headerRules is empty and headerSets is empty", () => {
    const m = manifest({ headerRules: [], headerSets: {} });
    expect(generateHeadersFile(m)).toBeUndefined();
  });

  it("returns undefined when a rule expands to nothing (cache 'page' only)", () => {
    const m = manifest({
      headerSets: {},
      headerRules: [{ match: "/**", cache: "page" }],
    });
    expect(generateHeadersFile(m)).toBeUndefined();
  });

  it("returns undefined when rule references a missing set name and has no cache or noindex", () => {
    const m = manifest({
      headerSets: {},
      headerRules: [{ match: "/**", set: "nonexistent" }],
    });
    expect(generateHeadersFile(m)).toBeUndefined();
  });

  it("produces identical output on two calls (deterministic)", () => {
    const m = manifest({
      headerSets: { security: { "X-Frame-Options": "DENY" } },
      headerRules: [
        { match: "/**", set: "security" },
        { match: "/_cms/data/**", cache: "data", noindex: true },
      ],
    });
    expect(generateHeadersFile(m)).toBe(generateHeadersFile(m));
  });

  it("skips headers whose name contains CR (\\r)", () => {
    const m = manifest({
      headerSets: {
        tainted: { "X-Bad\r-Name": "value", "X-Good-Name": "good" },
      },
      headerRules: [{ match: "/**", set: "tainted" }],
    });

    const result = generateHeadersFile(m);
    expect(result).toBe("/**\n  X-Good-Name: good\n");
  });

  it("skips headers whose name contains LF (\\n)", () => {
    const m = manifest({
      headerSets: {
        tainted: { "X-Bad\n-Name": "value", "X-Good-Name": "good" },
      },
      headerRules: [{ match: "/**", set: "tainted" }],
    });

    const result = generateHeadersFile(m);
    expect(result).toBe("/**\n  X-Good-Name: good\n");
  });

  it("skips headers whose value contains CR (\\r)", () => {
    const m = manifest({
      headerSets: {
        tainted: { "X-Bad-Value": "bad\rvalue", "X-Good-Name": "good" },
      },
      headerRules: [{ match: "/**", set: "tainted" }],
    });

    const result = generateHeadersFile(m);
    expect(result).toBe("/**\n  X-Good-Name: good\n");
  });

  it("skips headers whose value contains LF (\\n)", () => {
    const m = manifest({
      headerSets: {
        tainted: { "X-Bad-Value": "bad\nvalue", "X-Good-Name": "good" },
      },
      headerRules: [{ match: "/**", set: "tainted" }],
    });

    const result = generateHeadersFile(m);
    expect(result).toBe("/**\n  X-Good-Name: good\n");
  });

  it("skips headers whose value contains CRLF (\\r\\n)", () => {
    const m = manifest({
      headerSets: {
        tainted: { "X-Bad-Value": "bad\r\nvalue", "X-Good-Name": "good" },
      },
      headerRules: [{ match: "/**", set: "tainted" }],
    });

    const result = generateHeadersFile(m);
    expect(result).toBe("/**\n  X-Good-Name: good\n");
  });

  it("returns undefined when all headers are skipped due to CR/LF", () => {
    const m = manifest({
      headerSets: {
        tainted: { "X-Bad\r-Name": "value", "X-Bad-Value": "bad\nvalue" },
      },
      headerRules: [{ match: "/**", set: "tainted" }],
    });

    expect(generateHeadersFile(m)).toBeUndefined();
  });

  it("produces byte-for-byte stable output with mixed valid and CR/LF-tainted headers", () => {
    const m = manifest({
      headerSets: {
        mixed: {
          "X-Frame-Options": "DENY",
          "X-Bad\r-Name": "tainted",
          "X-Content-Type-Options": "nosniff",
          "X-Bad-Value": "also\ntainted",
        },
      },
      headerRules: [{ match: "/**", set: "mixed" }],
    });

    const result = generateHeadersFile(m);
    // Only the valid headers remain, skipping tainted ones
    expect(result).toBe("/**\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n");
    // Deterministic
    expect(generateHeadersFile(m)).toBe(result);
  });
});

// -----------------------------------------------------------------------------
// generateRedirectsFile
// -----------------------------------------------------------------------------

describe("generateRedirectsFile", () => {
  it("produces golden output with redirects only", () => {
    const m = manifest({
      redirects: [
        { from: "/old", to: "/new", status: 301 },
        { from: "/legacy", to: "/", status: 301 },
      ],
    });

    const expected = "/old /new 301\n/legacy / 301\n";
    expect(generateRedirectsFile(m)).toBe(expected);
  });

  it("returns undefined for empty redirects and no proxies (default)", () => {
    const m = manifest({ redirects: [], proxies: [] });
    expect(generateRedirectsFile(m)).toBeUndefined();
  });

  it("returns undefined for empty redirects and no proxies with includeProxies: true", () => {
    const m = manifest({ redirects: [], proxies: [] });
    expect(generateRedirectsFile(m, { includeProxies: true })).toBeUndefined();
  });

  it("produces the same bytes with or without includeProxies when there are redirects but no proxies", () => {
    const m = manifest({
      redirects: [{ from: "/old", to: "/new", status: 301 }],
      proxies: [],
    });
    expect(generateRedirectsFile(m, { includeProxies: true })).toBe(generateRedirectsFile(m));
  });

  it("produces golden output including proxy line when includeProxies is true", () => {
    const m = manifest({
      redirects: [{ from: "/old", to: "/new", status: 301 }],
      proxies: [{ pathPrefix: "/api/", upstream: "platform-api", required: true, cache: "no-store", noindex: true }],
    });

    const expected = "/old /new 301\n/api/* platform-api 200!\n";
    expect(generateRedirectsFile(m, { includeProxies: true })).toBe(expected);
  });

  it("omits proxy lines when includeProxies is false or omitted", () => {
    const m = manifest({
      redirects: [{ from: "/old", to: "/new", status: 301 }],
      proxies: [{ pathPrefix: "/api/", upstream: "platform-api", required: true, cache: "no-store", noindex: true }],
    });

    const expected = "/old /new 301\n";
    expect(generateRedirectsFile(m)).toBe(expected);
    expect(generateRedirectsFile(m, { includeProxies: false })).toBe(expected);
  });

  it("produces identical output on two calls (deterministic)", () => {
    const m = manifest({
      redirects: [{ from: "/old", to: "/new", status: 301 }],
      proxies: [{ pathPrefix: "/api/", upstream: "platform-api", required: true, cache: "no-store", noindex: true }],
    });
    expect(generateRedirectsFile(m, { includeProxies: true })).toBe(generateRedirectsFile(m, { includeProxies: true }));
  });
});

// -----------------------------------------------------------------------------
// generateGitHubPagesArtifact
// -----------------------------------------------------------------------------

describe("generateGitHubPagesArtifact", () => {
  it("produces deep equality and JSON.stringify byte comparison", () => {
    const m = manifest({ requires: ["headers", "redirects", "proxy"] });
    const artifact = generateGitHubPagesArtifact(m);

    expect(artifact).toEqual({
      outputDir: "out",
      gaps: [
        { requirement: "headers", effect: "GitHub Pages cannot serve custom response headers." },
        { requirement: "redirects", effect: "GitHub Pages cannot serve the release's redirects." },
        { requirement: "proxy", effect: "GitHub Pages cannot serve the release's proxy upstreams." },
      ],
      environment: "github-pages",
      permissions: { pages: "write", idToken: "write" },
    });

    expect(JSON.stringify(artifact)).toBe(JSON.stringify(generateGitHubPagesArtifact(m)));
  });

  it("uses default outputDir 'out' when not specified", () => {
    const m = manifest({ requires: [] });
    expect(generateGitHubPagesArtifact(m).outputDir).toBe("out");
  });

  it("uses explicit outputDir when specified", () => {
    const m = manifest({ requires: [] });
    expect(generateGitHubPagesArtifact(m, "dist").outputDir).toBe("dist");
  });

  it("requires ['headers', 'redirects', 'proxy'] yields exactly those three gaps in that order", () => {
    const m = manifest({ requires: ["headers", "redirects", "proxy"] });
    const artifact = generateGitHubPagesArtifact(m);

    expect(artifact.gaps).toHaveLength(3);
    expect(artifact.gaps[0]).toEqual({
      requirement: "headers",
      effect: "GitHub Pages cannot serve custom response headers.",
    });
    expect(artifact.gaps[1]).toEqual({
      requirement: "redirects",
      effect: "GitHub Pages cannot serve the release's redirects.",
    });
    expect(artifact.gaps[2]).toEqual({
      requirement: "proxy",
      effect: "GitHub Pages cannot serve the release's proxy upstreams.",
    });
  });

  it("requires ['cleanUrls', 'notFound'] yields zero gaps (supported by GitHub Pages)", () => {
    const m = manifest({ requires: ["cleanUrls", "notFound"] });
    const artifact = generateGitHubPagesArtifact(m);
    expect(artifact.gaps).toHaveLength(0);
  });

  it("two calls stringify identically (deterministic)", () => {
    const m = manifest({ requires: ["headers", "redirects", "proxy"] });
    expect(JSON.stringify(generateGitHubPagesArtifact(m))).toBe(JSON.stringify(generateGitHubPagesArtifact(m)));
  });
});

// -----------------------------------------------------------------------------
// computeDeployPlan
// -----------------------------------------------------------------------------

describe("computeDeployPlan", () => {
  const fullManifest = manifest({
    headerSets: { security: { "X-Frame-Options": "DENY" } },
    headerRules: [{ match: "/**", set: "security" }],
    redirects: [{ from: "/old", to: "/new", status: 301 }],
    proxies: [{ pathPrefix: "/api/", upstream: "platform-api", required: true, cache: "no-store", noindex: true }],
    requires: ["headers", "redirects", "proxy", "cleanUrls", "notFound"],
  });

  describe("netlify", () => {
    it("has all capabilities true, files with proxy line, and no gaps", () => {
      const plan = computeDeployPlan(fullManifest, { target: "netlify", projectName: "synthetic-site" });

      expect(plan.target).toBe("netlify");
      expect(plan.capabilities).toEqual({
        headers: true,
        redirects: true,
        proxy: true,
        cleanUrls: true,
        notFound: true,
      });
      expect(plan.files.map((f) => f.path)).toEqual(["_headers", "_redirects"]);
      expect(plan.files[1].content).toContain("/api/* platform-api 200!");
      expect(plan.gaps).toHaveLength(0);

      // JSON.stringify byte comparison
      expect(JSON.stringify(plan)).toBe(
        JSON.stringify(computeDeployPlan(fullManifest, { target: "netlify", projectName: "synthetic-site" })),
      );
    });
  });

  describe("cloudflare-pages", () => {
    it("has proxy capability false, one gap for proxy, _redirects without proxy line", () => {
      const plan = computeDeployPlan(fullManifest, { target: "cloudflare-pages", projectName: "synthetic-site" });

      expect(plan.target).toBe("cloudflare-pages");
      expect(plan.capabilities).toEqual({
        headers: true,
        redirects: true,
        proxy: false,
        cleanUrls: true,
        notFound: true,
      });
      expect(plan.files.map((f) => f.path)).toEqual(["_headers", "_redirects"]);
      expect(plan.files[1].content).not.toContain("platform-api");
      expect(plan.files[1].content).toBe(generateRedirectsFile(fullManifest, { includeProxies: false }));
      expect(plan.gaps).toHaveLength(1);
      expect(plan.gaps[0]).toEqual({
        requirement: "proxy",
        effect: "The cloudflare-pages target cannot serve the release's proxy upstreams.",
      });

      // JSON.stringify byte comparison
      expect(JSON.stringify(plan)).toBe(
        JSON.stringify(computeDeployPlan(fullManifest, { target: "cloudflare-pages", projectName: "synthetic-site" })),
      );
    });
  });

  describe("github-pages", () => {
    it("has headers/redirects/proxy false, exactly three gaps in requires order, files empty", () => {
      const plan = computeDeployPlan(fullManifest, { target: "github-pages", projectName: "synthetic-site" });

      expect(plan.target).toBe("github-pages");
      expect(plan.capabilities).toEqual({
        headers: false,
        redirects: false,
        proxy: false,
        cleanUrls: true,
        notFound: true,
      });
      expect(plan.files).toHaveLength(0);
      expect(plan.gaps).toHaveLength(3);
      expect(plan.gaps[0]).toEqual({
        requirement: "headers",
        effect: "The github-pages target cannot serve custom response headers.",
      });
      expect(plan.gaps[1]).toEqual({
        requirement: "redirects",
        effect: "The github-pages target cannot serve the release's redirects.",
      });
      expect(plan.gaps[2]).toEqual({
        requirement: "proxy",
        effect: "The github-pages target cannot serve the release's proxy upstreams.",
      });

      // JSON.stringify byte comparison
      expect(JSON.stringify(plan)).toBe(
        JSON.stringify(computeDeployPlan(fullManifest, { target: "github-pages", projectName: "synthetic-site" })),
      );
    });

    it("requires all five on github-pages -> three capabilities false and three gaps", () => {
      const m = manifest({ requires: ["headers", "redirects", "proxy", "cleanUrls", "notFound"] });
      const plan = computeDeployPlan(m, { target: "github-pages", projectName: "synthetic-site" });

      expect(plan.capabilities.headers).toBe(false);
      expect(plan.capabilities.redirects).toBe(false);
      expect(plan.capabilities.proxy).toBe(false);
      expect(plan.capabilities.cleanUrls).toBe(true);
      expect(plan.capabilities.notFound).toBe(true);
      expect(plan.gaps).toHaveLength(3);
    });

    it("requires ['cleanUrls', 'notFound'] on github-pages -> no gaps and no throw", () => {
      const m = manifest({ requires: ["cleanUrls", "notFound"] });
      const plan = computeDeployPlan(m, { target: "github-pages", projectName: "synthetic-site" });

      expect(plan.gaps).toHaveLength(0);
    });
  });

  describe("empty manifest", () => {
    it("produces files [] and gaps [] for every target", () => {
      const emptyManifest = manifest({
        headerSets: {},
        headerRules: [],
        redirects: [],
        proxies: [],
        requires: [],
      });

      for (const target of ["github-pages", "cloudflare-pages", "netlify"] as const) {
        const plan = computeDeployPlan(emptyManifest, { target, projectName: "synthetic-site" });
        expect(plan.files).toHaveLength(0);
        expect(plan.gaps).toHaveLength(0);
      }
    });
  });

  it("two calls stringify identically (deterministic)", () => {
    const plan1 = computeDeployPlan(fullManifest, { target: "netlify", projectName: "synthetic-site" });
    const plan2 = computeDeployPlan(fullManifest, { target: "netlify", projectName: "synthetic-site" });
    expect(JSON.stringify(plan1)).toBe(JSON.stringify(plan2));
  });
});

// -----------------------------------------------------------------------------
// githubPagesAdapter
// -----------------------------------------------------------------------------

describe("githubPagesAdapter", () => {
  const minimalManifest = manifest({
    headerSets: {},
    headerRules: [],
    redirects: [],
    proxies: [],
    requires: [],
  });

  const fullRequiresManifest = manifest({
    headerSets: { security: { "X-Frame-Options": "DENY" } },
    headerRules: [{ match: "/**", set: "security" }],
    redirects: [{ from: "/old", to: "/new", status: 301 }],
    proxies: [{ pathPrefix: "/api/", upstream: "platform-api", required: true, cache: "no-store", noindex: true }],
    requires: ["headers", "redirects", "proxy"],
  });

  const cleanUrlsOnlyManifest = manifest({
    requires: ["cleanUrls", "notFound"],
  });

  const mixedManifest = manifest({
    requires: ["headers", "cleanUrls", "notFound"],
  });

  describe("golden adapter plans", () => {
    it("minimal manifest: no requirements, empty files and gaps", () => {
      const plan = githubPagesAdapter.plan(minimalManifest, { target: "github-pages", projectName: "synthetic-site" });

      expect(plan.target).toBe("github-pages");
      expect(plan.capabilities).toEqual({
        headers: false,
        redirects: false,
        proxy: false,
        cleanUrls: true,
        notFound: true,
      });
      expect(plan.files).toEqual([]);
      expect(plan.gaps).toEqual([]);
    });

    it("manifest requiring headers/redirects/proxy: three gaps with exact effects, files empty", () => {
      const plan = githubPagesAdapter.plan(fullRequiresManifest, {
        target: "github-pages",
        projectName: "synthetic-site",
      });

      expect(plan.target).toBe("github-pages");
      expect(plan.files).toEqual([]);
      expect(plan.gaps).toHaveLength(3);
      expect(plan.gaps[0]).toEqual({
        requirement: "headers",
        effect: "The github-pages target cannot serve custom response headers.",
      });
      expect(plan.gaps[1]).toEqual({
        requirement: "redirects",
        effect: "The github-pages target cannot serve the release's redirects.",
      });
      expect(plan.gaps[2]).toEqual({
        requirement: "proxy",
        effect: "The github-pages target cannot serve the release's proxy upstreams.",
      });
    });

    it("manifest requiring only cleanUrls/notFound: no gaps", () => {
      const plan = githubPagesAdapter.plan(cleanUrlsOnlyManifest, {
        target: "github-pages",
        projectName: "synthetic-site",
      });

      expect(plan.target).toBe("github-pages");
      expect(plan.files).toEqual([]);
      expect(plan.gaps).toEqual([]);
    });

    it("mixed manifest: gaps only for unsupported requirements", () => {
      const plan = githubPagesAdapter.plan(mixedManifest, { target: "github-pages", projectName: "synthetic-site" });

      expect(plan.target).toBe("github-pages");
      expect(plan.files).toEqual([]);
      expect(plan.gaps).toHaveLength(1);
      expect(plan.gaps[0]).toEqual({
        requirement: "headers",
        effect: "The github-pages target cannot serve custom response headers.",
      });
    });
  });

  describe("target pinning", () => {
    it("plan with target cloudflare-pages returns github-pages with github-pages capabilities and gaps", () => {
      const plan = githubPagesAdapter.plan(fullRequiresManifest, {
        target: "cloudflare-pages",
        projectName: "synthetic-site",
      });

      expect(plan.target).toBe("github-pages");
      expect(plan.capabilities).toEqual({
        headers: false,
        redirects: false,
        proxy: false,
        cleanUrls: true,
        notFound: true,
      });
      expect(plan.gaps).toHaveLength(3);
      expect(plan.gaps[0].requirement).toBe("headers");
      expect(plan.gaps[1].requirement).toBe("redirects");
      expect(plan.gaps[2].requirement).toBe("proxy");
    });

    it("plan with target netlify returns github-pages with github-pages capabilities and gaps", () => {
      const plan = githubPagesAdapter.plan(fullRequiresManifest, { target: "netlify", projectName: "synthetic-site" });

      expect(plan.target).toBe("github-pages");
      expect(plan.capabilities).toEqual({
        headers: false,
        redirects: false,
        proxy: false,
        cleanUrls: true,
        notFound: true,
      });
      expect(plan.gaps).toHaveLength(3);
      expect(plan.gaps[0].requirement).toBe("headers");
      expect(plan.gaps[1].requirement).toBe("redirects");
      expect(plan.gaps[2].requirement).toBe("proxy");
    });
  });

  describe("capabilities equality", () => {
    it("githubPagesAdapter.capabilities deep-equals computeDeployPlan capabilities for github-pages", () => {
      const plan = computeDeployPlan(minimalManifest, { target: "github-pages", projectName: "synthetic-site" });
      expect(githubPagesAdapter.capabilities).toEqual(plan.capabilities);
    });
  });

  describe("negative cases", () => {
    it("empty manifest produces exactly files [] and gaps []", () => {
      const emptyManifest = manifest({
        headerSets: {},
        headerRules: [],
        redirects: [],
        proxies: [],
        requires: [],
      });

      const plan = githubPagesAdapter.plan(emptyManifest, { target: "github-pages", projectName: "synthetic-site" });
      expect(plan.files).toEqual([]);
      expect(plan.gaps).toEqual([]);
    });
  });

  it("two calls stringify identically (deterministic)", () => {
    const plan1 = githubPagesAdapter.plan(fullRequiresManifest, {
      target: "github-pages",
      projectName: "synthetic-site",
    });
    const plan2 = githubPagesAdapter.plan(fullRequiresManifest, {
      target: "github-pages",
      projectName: "synthetic-site",
    });
    expect(JSON.stringify(plan1)).toBe(JSON.stringify(plan2));
  });
});
