/**
 * The standalone render option: a local site with no platform gets no `/api/` proxy and no
 * `proxy` requirement; the default (platform) render keeps its exact bytes. Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { renderRelease } from "../../src/react/render/index.js";
import { sha256Hex } from "../../src/render/hash.js";
import { CSP_ORIGINS_PRE_SPLIT, inputFor } from "./render-helpers.js";

/** One digest over every release file (path, then content hash), manifest included. */
function releaseDigest(result: ReturnType<typeof renderRelease>): string {
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return sha256Hex(result.files.map((file) => `${file.path} ${file.sha256}`).join("\n"));
}

describe("renderRelease standalone option", () => {
  it("default render bytes keep the accepted digests, with the pre-split CSP origins", () => {
    const cspOrigins = CSP_ORIGINS_PRE_SPLIT;
    expect(releaseDigest(renderRelease(inputFor("tenant-a", { cspOrigins })))).toBe(
      // Re-taken after the theme CSS moved from each page's inline `<style>` to the shared `/_cms/theme.css`.
      // Re-taken after every page gained its page id attribute.
      "94429d53bd317336aff6a5bc8c79a5e4f4c84ea3124d6f4b1e1dec410712311f",
    );
    expect(releaseDigest(renderRelease(inputFor("tenant-b", { cspOrigins })))).toBe(
      // Re-taken for the same shared-theme change and the page id attribute.
      "3f7dd20736bd3b4920354a5a39709f6dfd8a52b47991675ea4b61001e66145a8",
    );
  });

  it("standalone: no proxy and no proxy requirement; every other file is the same", () => {
    const platform = renderRelease(inputFor("tenant-b"));
    const local = renderRelease(inputFor("tenant-b", { standalone: true }));
    if (!platform.ok || !local.ok) throw new Error("render failed");
    expect(local.manifest.proxies).toEqual([]);
    expect(local.manifest.requires).toEqual(["headers", "redirects", "cleanUrls", "notFound"]);
    expect({ ...local.manifest, proxies: platform.manifest.proxies, requires: platform.manifest.requires }).toEqual(
      platform.manifest,
    );
    const others = (result: typeof local) =>
      result.files.filter((file) => file.path !== "/cms-release.json").map((file) => file.sha256);
    expect(others(local)).toEqual(others(platform));
  });
});
