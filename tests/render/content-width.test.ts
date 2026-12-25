/**
 * Page content width: `site.theme.layout.contentWidth` (an integer in px, 960 to 1600) emits one custom property and one
 * page rule on the `<main>` that follows the site header. A document without `layout` emits neither, and renders the
 * same bytes as before the key existed (the parity and hero goldens prove it). Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderRelease } from "../../src/react/render/index.js";
import { ThemeSchema } from "../../src/schema/site-document.js";
import { sha256Hex } from "../../src/render/hash.js";
import { FIXTURES, heroDocument, inputFor } from "./render-helpers.js";

/** Every file's sha256 and the manifest, the release's whole output (the shape of `golden/hero-page.json`). */
function releaseDigest(document: Record<string, any>) {
  const result = renderRelease(inputFor("tenant-a", { document: document as never }));
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return {
    files: Object.fromEntries(result.files.map((file) => [file.path, sha256Hex(file.content)])),
    manifest: result.manifest,
  };
}

const COLUMN_RULE = ".site-header~main{width:min(var(--cms-content-width),100% - 2rem);margin-inline:auto}";

/** The home page's theme `<style>` content, from `:root` on. */
function emitted(name: "tenant-a" | "tenant-b", layout?: unknown): string {
  const input = inputFor(name);
  const document = structuredClone(input.document) as Record<string, any>;
  if (layout !== undefined) document.site.theme = { ...document.site.theme, layout };
  const result = renderRelease({ ...input, document: document as never });
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  const home = result.files.find((file) => file.path === "/index.html")!;
  return /<style>(:root[^<]*)<\/style>/.exec(new TextDecoder().decode(home.content))![1]!;
}

describe("contentWidth schema", () => {
  it.each([960, 1508, 1600])("accepts %i", (contentWidth) => {
    expect(ThemeSchema.safeParse({ layout: { contentWidth } }).success).toBe(true);
  });

  it("accepts an empty layout (no column)", () => {
    expect(ThemeSchema.safeParse({ layout: {} }).success).toBe(true);
  });

  it.each([959, 1601, 1200.5, "1200", "1200px", null])("refuses %j", (contentWidth) => {
    expect(ThemeSchema.safeParse({ layout: { contentWidth } }).success).toBe(false);
  });

  it("refuses an unknown key under layout", () => {
    expect(ThemeSchema.safeParse({ layout: { contentWidth: 1200, gap: 8 } }).success).toBe(false);
  });
});

describe("contentWidth CSS", () => {
  it("emits the property from the parsed integer and the one column rule", () => {
    const style = emitted("tenant-a", { contentWidth: 1508 });
    expect(style).toContain("--cms-content-width:1508px");
    expect(style).toContain(COLUMN_RULE);
    expect(style.split(COLUMN_RULE)).toHaveLength(2);
  });

  it("puts the rule after the hero rules and before the surface rules", () => {
    const style = emitted("tenant-a", { contentWidth: 1200 });
    expect(style.indexOf(COLUMN_RULE)).toBeGreaterThan(style.indexOf("body{margin:0"));
  });

  it("emits nothing without layout or without contentWidth", () => {
    for (const style of [emitted("tenant-a"), emitted("tenant-a", {})]) {
      expect(style).not.toContain("--cms-content-width");
      expect(style).not.toContain(".site-header~main");
    }
  });

  it("applies to no <main> of a logo-only release: its markup has no site header", () => {
    const input = inputFor("tenant-b");
    const document = structuredClone(input.document) as Record<string, any>;
    document.site.theme = { layout: { contentWidth: 1200 } };
    const result = renderRelease({ ...input, document: document as never });
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const home = new TextDecoder().decode(result.files.find((file) => file.path === "/index.html")!.content);
    expect(home).not.toContain('class="site-header"');
    expect(home).toContain("<main>");
  });

  it("refuses an out-of-range value as an invalid document", () => {
    const input = inputFor("tenant-a");
    const document = structuredClone(input.document) as Record<string, any>;
    document.site.theme = { layout: { contentWidth: 2000 } };
    expect(renderRelease({ ...input, document: document as never }).ok).toBe(false);
  });
});

describe("content width golden", () => {
  it("a hero page with contentWidth 1508 renders to the reference, every file and the manifest", () => {
    const document = heroDocument();
    document.site.theme = { layout: { contentWidth: 1508 } };
    expect(releaseDigest(document)).toEqual(
      JSON.parse(readFileSync(join(FIXTURES, "golden", "content-width-page.json"), "utf8")),
    );
  });
});
