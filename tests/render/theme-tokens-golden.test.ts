/**
 * Golden for the synthetic fixture that sets every optional theme token at once. The digest pins the whole release, so a
 * later change to any emitted byte is visible; fixtures without the new tokens keep their existing goldens.
 * Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../../src/render/hash.js";
import { renderRelease } from "../../src/react/render/index.js";
import { FIXTURES, inputFor } from "./render-helpers.js";

const GOLDEN = join(FIXTURES, "golden", "theme-tokens.json");

function themeTokensDocument(): Record<string, any> {
  return JSON.parse(readFileSync(join(FIXTURES, "theme-tokens.json"), "utf8"));
}

/** Every file's sha256 and the manifest, the release's whole output. */
function releaseDigest(document: Record<string, any>) {
  const result = renderRelease(inputFor("tenant-a", { document }));
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return {
    files: Object.fromEntries(result.files.map((file) => [file.path, sha256Hex(file.content)])),
    manifest: result.manifest,
  };
}

describe("all-tokens fixture", () => {
  it("sets every new token, including the 56px hero title step", () => {
    const document = themeTokensDocument();
    expect(document.site.theme.headings).toEqual({ size: "xl" });
    expect(document.site.theme.layout).toEqual({
      contentWidth: 1200,
      sectionSpacing: "lg",
      sectionGap: "sm",
      heroGap: "lg",
    });
    expect(document.site.theme.links).toEqual({ color: "accent2", underline: "hover" });
    expect(document.site.theme.hero).toEqual({ titleSize: "lg2", titleSizeMobile: "md" });
    expect(document.site.colors.heading).toBe("#112233");
    expect(document.site.theme.surfaces.dark.heading).toBe("#ddeeff");
    expect(document.site.theme.surfaces.dark.headingSize).toBe("2xl");
    expect(document.site.theme.surfaces.light.headingSize).toBeUndefined();
    expect(document.site.theme.surfaces.light.heading).toBe("#112233");
  });

  it("the whole release equals the committed golden", () => {
    expect(releaseDigest(themeTokensDocument())).toEqual(JSON.parse(readFileSync(GOLDEN, "utf8")));
  });
});
