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
  it("default render bytes are unchanged (byte regression, digests taken before the platform split, with the pre-split CSP origins)", () => {
    const cspOrigins = CSP_ORIGINS_PRE_SPLIT;
    expect(releaseDigest(renderRelease(inputFor("tenant-a", { cspOrigins })))).toBe(
      // Theme change: new digest, taken after the inline body font stack became `var(--cms-font-body, <stack>)`;
      // theme.test.ts proves the only change from the previous digest (d60baafa...) is that stack.
      // Re-taken for tenant-a only (its tag manager bootstrap now carries the consent default and the neutral marker); tenant-b, which sets no container, is unchanged.
      // Re-taken for the current-page marker (the `aria-current` attribute and its rule on the pages a menu link points at); theme.test.ts proves that is the only change.
      "89153db480460322bbb2a13400e3dd8453ad8c78b44a62e0f3c89bfedc0c023b",
    );
    expect(releaseDigest(renderRelease(inputFor("tenant-b", { cspOrigins })))).toBe(
      "8761bce820370f6b2e4264ec45d60155362956f7467c5c724dac70ac04effb83",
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
