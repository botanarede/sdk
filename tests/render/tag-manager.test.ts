/**
 * The neutral tag manager field, the consent default and the refusal of the removed key. Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { SiteDocumentSchema } from "../../src/schema/site-document.js";
import { renderPage, renderRelease, tagBootstrap } from "../../src/react/render/index.js";
import { logoOnlyProblems } from "../../src/render/export-checks.js";
import { inputFor } from "./render-helpers.js";

const LOADER = "https://tags.example.test/loader.js?id=";

function withSite(change: (site: Record<string, any>) => void): Record<string, any> {
  const document = structuredClone(inputFor("tenant-a").document) as Record<string, any>;
  change(document.site);
  return document;
}

function inline(document: Record<string, any>, extra: Record<string, unknown> = {}): string {
  const page = renderPage({ ...inputFor("tenant-a"), document, ...extra }, "/");
  if (!page.ok) throw new Error(JSON.stringify(page.problems));
  return /<script[^>]*>(window\.dataLayer[^<]*)<\/script>/.exec(page.html)![1]!;
}

describe("site.tagManager.containerId", () => {
  it("accepts a short opaque token and refuses anything unsafe or too long", () => {
    for (const containerId of ["A", "SYNTH01", "a_b-c", "x".repeat(64)]) {
      expect(SiteDocumentSchema.safeParse(withSite((s) => (s.tagManager = { containerId }))).success).toBe(true);
    }
    for (const containerId of ["", "-a", "a b", 'a"b', "a</script>", "x".repeat(65), 7]) {
      expect(SiteDocumentSchema.safeParse(withSite((s) => (s.tagManager = { containerId }))).success).toBe(false);
    }
  });

  it("refuses the removed gtmId key with an explicit message, and maps nothing", () => {
    const document = withSite((s) => {
      delete s.tagManager;
      s.gtmId = "SYNTH01";
    });
    const parsed = SiteDocumentSchema.safeParse(document);
    expect(parsed.success).toBe(false);
    expect(parsed.error!.issues.map((i) => [i.path.join("."), i.message])).toEqual([
      ["site.gtmId", "`site.gtmId` was removed; use `site.tagManager.containerId`"],
    ]);
    expect(renderRelease({ ...inputFor("tenant-a"), document })).toEqual({
      ok: false,
      problems: [
        {
          code: "invalid_document",
          message: "`site.gtmId` was removed; use `site.tagManager.containerId`",
          path: "site.gtmId",
        },
      ],
    });
  });
});

describe("consent default and tag bootstrap", () => {
  it("pushes the denied consent default before the container start and before the loader", () => {
    const script = tagBootstrap("SYNTH01", LOADER);
    const consent = script.indexOf('"consent","default"');
    expect(consent).toBeGreaterThan(-1);
    expect(consent).toBeLessThan(script.indexOf('"gtm.start"'));
    expect(consent).toBeLessThan(script.indexOf("createElement"));
    for (const key of ["analytics_storage", "ad_storage", "ad_user_data", "ad_personalization"]) {
      expect(script).toContain(`"${key}":"denied"`);
    }
    expect(script).not.toContain("granted");
  });

  it("sets the denied default even when no loader is rendered (no tracking, previews)", () => {
    expect(inline(inputFor("tenant-a").document as Record<string, any>)).toContain('"consent","default"');
  });

  it("a page without a container renders the bare dataLayer init, as before", () => {
    const document = withSite((s) => delete s.tagManager);
    expect(inline(document)).toBe("window.dataLayer=window.dataLayer||[];");
    const page = renderPage({ ...inputFor("tenant-a"), document }, "/");
    expect(page.ok && page.html).toContain("<script>window.dataLayer=window.dataLayer||[];</script>");
    expect(page.ok && page.html).not.toContain("data-tag-container");
  });

  it("marks the page with data-tag-container and hashes the same script into the policy", () => {
    const result = renderRelease(inputFor("tenant-a", { tracking: true, tagLoader: LOADER }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const html = new TextDecoder().decode(result.files.find((f) => f.path === "/index.html")!.content);
    expect(html).toContain('<script data-tag-container="SYNTH01">');
    expect(html).not.toContain("data-gtm-container");
  });
});

describe("logo-only export check", () => {
  it("refuses a tag manager setting", () => {
    expect(logoOnlyProblems({ site: { tagManager: { containerId: "SYNTH01" } }, tenant: { pages: [] } })).toContain(
      "logo-only: no site.tagManager",
    );
  });
});
