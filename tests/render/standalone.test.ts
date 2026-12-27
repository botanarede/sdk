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
      "3b5b6abce9b5937537456f42c95d1180c301c3547a814ba1e4fc50b739ab62fc",
    );
    expect(releaseDigest(renderRelease(inputFor("tenant-b", { cspOrigins })))).toBe(
      // Re-taken for the same shared-theme change.
      "ac45a9cdf2532f18aa548358d294add4ca0df1cefee2dc9603e9b72414bd124b",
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
