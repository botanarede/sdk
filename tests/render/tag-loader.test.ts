/**
 * The tag manager loader URL is an engine input. The platform supplies it; without it no container script loads;
 * a malformed URL is a `RenderProblem`. Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderPage, renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { inputFor } from "./render-helpers.js";

/** Test fixture only: the loader URL the engine had hard-coded before the platform split. */
const TAG_LOADER_PRE_SPLIT = "https://www.googletagmanager.com/gtm.js?id=";

function inlineScript(overrides: Partial<RenderInput>): string {
  const page = renderPage(inputFor("tenant-a", overrides), "/");
  if (!page.ok) throw new Error(JSON.stringify(page.problems));
  return /<script data-tag-container="[^"]*">([^<]*)<\/script>/.exec(page.html)![1]!;
}

const CONSENT_DEFAULT =
  '(function(){window.dataLayer.push(arguments);})("consent","default",{"ad_personalization":"denied","ad_storage":"denied","ad_user_data":"denied","analytics_storage":"denied"});';
const BASE =
  "window.dataLayer=window.dataLayer||[];" +
  CONSENT_DEFAULT +
  'window.dataLayer.push({"gtm.start":Date.now(),event:"gtm.js",container:"SYNTH01"});';

describe("tag manager loader URL as an engine input", () => {
  it("with the pre-split URL and tracking on, the inline script equals the one the engine hard-coded, byte for byte", () => {
    expect(inlineScript({ tracking: true, tagLoader: TAG_LOADER_PRE_SPLIT })).toBe(
      BASE +
        '(function(){var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtm.js?id="+"SYNTH01";document.head.appendChild(s);})();',
    );
  });

  it("no loader without the URL, and none without tracking", () => {
    expect(inlineScript({})).toBe(BASE);
    expect(inlineScript({ tracking: true })).toBe(BASE);
    expect(inlineScript({ tagLoader: TAG_LOADER_PRE_SPLIT })).toBe(BASE);
  });

  it.each([
    ["http://tags.example.test/loader.js?id="],
    ["https://localhost/loader.js"],
    ["https://Tags.example.test/loader.js"],
    ['https://tags.example.test/"+alert(1)+"'],
    ["https://tags.example.test/</script>"],
    ["https://tags.example.test/a b"],
    ["javascript:alert(1)"],
    [""],
  ])("refuses %j with invalid_tag_loader and renders nothing", (tagLoader) => {
    const input = inputFor("tenant-a", { tracking: true, tagLoader });
    expect(renderRelease(input)).toEqual({
      ok: false,
      problems: [{ code: "invalid_tag_loader", message: "tagLoader is not an https URL" }],
    });
    expect(renderPage(input, "/")).toMatchObject({ ok: false, problems: [{ code: "invalid_tag_loader" }] });
  });

  it("the engine source names no loader origin", () => {
    for (const file of ["seo.ts", "render-release.ts"]) {
      const source = readFileSync(join(__dirname, "..", "..", "src", "react", "render", file), "utf8");
      const literals = source.match(/["'`]https:\/\/[^"'`]*/g) ?? [];
      expect(literals.filter((literal) => literal.slice(1) !== "https://schema.org")).toEqual([]);
      expect(source).not.toContain(new URL(TAG_LOADER_PRE_SPLIT).host);
    }
  });
});
