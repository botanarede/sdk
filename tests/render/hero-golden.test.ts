/**
 * Hero golden: a home page whose carousel has an overlay title, previous and next buttons and three slides renders
 * byte-identical to the committed reference (every file and the manifest) when the theme sets no hero keys and the
 * section sets no `dots`. The reference was produced by the engine before the hero theme keys existed. Synthetic
 * data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../../src/render/hash.js";
import { renderRelease } from "../../src/render/index.js";
import { FIXTURES, fixture, inputFor } from "./render-helpers.js";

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

/** Every file's sha256 and the manifest, the release's whole output. */
export function releaseDigest(document: Record<string, any>) {
  const result = renderRelease(inputFor("tenant-a", { document: document as never }));
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return {
    files: Object.fromEntries(result.files.map((file) => [file.path, sha256Hex(file.content)])),
    manifest: result.manifest,
  };
}

const GOLDEN = join(FIXTURES, "golden", "hero-page.json");

describe("hero page without hero theme keys", () => {
  it("the fixture really has an overlay title, both buttons and the dots (positive control)", () => {
    const result = renderRelease(inputFor("tenant-a", { document: heroDocument() as never }));
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const home = new TextDecoder().decode(result.files.find((file) => file.path === "/index.html")!.content);
    expect(home).toContain(">Synthetic Venue A</h1>");
    expect(home).toContain('aria-label="Previous slide"');
    expect(home).toContain('aria-label="Next slide"');
    expect(home).toContain('aria-label="Go to slide 3"');
  });

  it("every file and the manifest equal the reference byte for byte", () => {
    expect(releaseDigest(heroDocument())).toEqual(JSON.parse(readFileSync(GOLDEN, "utf8")));
  });
});
