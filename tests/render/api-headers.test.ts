/**
 * The API header names are an engine input. The platform supplies them through `RenderInput.apiHeaders`; every page
 * payload carries them, and only then does the browser runtime create an API client. Without them the payload has no
 * `apiHeaders` key (the bytes stay as before) and the page makes no API call. Names that are not distinct lowercase
 * header tokens are a `RenderProblem` (an output check, not a security control). Synthetic data only.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderPage, renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { sha256Hex } from "../../src/render/hash.js";
import type { SitePayload } from "../../src/render/site-payload.js";
import { pageApi } from "../../src/render/browser/page-api.js";
import { INERT_API } from "../../src/render/inert-api.js";
import type { ApiHeaderNames } from "../../src/contracts/index.js";
import { CSP_ORIGINS_PRE_SPLIT, inputFor } from "./render-helpers.js";

const NAMES: ApiHeaderNames = { attestation: "x-test-attestation", tenantHost: "x-test-tenant" };

function releaseOf(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result;
}

function releaseDigest(input: RenderInput): string {
  return sha256Hex(
    releaseOf(input)
      .files.map((file) => `${file.path} ${file.sha256}`)
      .join("\n"),
  );
}

/** The `__cms_data` payload of every HTML file of a release, by path. */
function payloads(input: RenderInput): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  for (const file of releaseOf(input).files) {
    if (!file.path.endsWith(".html")) continue;
    const html = new TextDecoder().decode(file.content);
    const json = /<script type="application\/json" id="__cms_data">([^<]*)<\/script>/.exec(html)![1]!;
    out.set(file.path, JSON.parse(json) as Record<string, unknown>);
  }
  return out;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API header names as an engine input", () => {
  it("without apiHeaders no page payload has the key, and the release equals one with the field undefined", () => {
    for (const name of ["tenant-a", "tenant-b"] as const) {
      const pages = payloads(inputFor(name));
      expect(pages.size).toBeGreaterThan(1);
      for (const payload of pages.values()) expect(Object.keys(payload)).not.toContain("apiHeaders");
      expect(releaseDigest(inputFor(name, { apiHeaders: undefined }))).toBe(releaseDigest(inputFor(name)));
    }
  });

  it("with apiHeaders every page payload carries exactly the given names (route pages and 404)", () => {
    const pages = payloads(inputFor("tenant-a", { apiHeaders: { ...NAMES } }));
    expect([...pages.keys()]).toContain("/404.html");
    for (const payload of pages.values()) expect(payload.apiHeaders).toEqual(NAMES);
    const page = renderPage(inputFor("tenant-a", { apiHeaders: NAMES }), "/");
    expect(page.ok && page.html).toContain(
      '"apiHeaders":{"attestation":"x-test-attestation","tenantHost":"x-test-tenant"}',
    );
  });

  it("only the page HTML and the manifest change; every other file is the same", () => {
    const plain = releaseOf(inputFor("tenant-a"));
    const named = releaseOf(inputFor("tenant-a", { apiHeaders: NAMES }));
    const byPath = (result: typeof plain) => new Map(result.files.map((file) => [file.path, file.sha256]));
    const before = byPath(plain);
    const after = byPath(named);
    expect([...after.keys()]).toEqual([...before.keys()]);
    const changed = [...after.keys()].filter((path) => after.get(path) !== before.get(path));
    expect(changed.length).toBeGreaterThan(0);
    for (const path of changed) expect(path.endsWith(".html") || path === "/cms-release.json").toBe(true);
    expect(named.manifest.headerSets).toEqual(plain.manifest.headerSets);
  });

  it("pinned release digest of a render with apiHeaders (and the pre-split CSP origins)", () => {
    expect(releaseDigest(inputFor("tenant-a", { cspOrigins: CSP_ORIGINS_PRE_SPLIT, apiHeaders: NAMES }))).toBe(
      // Theme change: re-taken after the inline body font stack became `var(--cms-font-body, <stack>)` (was 7146825a...).
      // Re-taken for tenant-a only (its tag manager bootstrap now carries the consent default and the neutral marker); tenant-b, which sets no container, is unchanged.
      // Re-taken for the current-page marker (the `aria-current` attribute and its rule on the pages a menu link points at); theme.test.ts proves that is the only change.
      // Re-taken after the theme CSS moved to the shared `/_cms/theme.css` file.
      // Re-taken after every page gained its page id attribute, the chrome its part hooks and the manifest
      // its theme CSS contract.
      // Re-taken because the release gained the text file `/_cms/text/<locale>.json`, its manifest entry and header rule.
      "fc66780ee318c6205d9ae6a3b146acb2b35e31ecf1662513bbf473f41714c58e",
    );
  });

  it.each([
    [
      { attestation: "X-Test-Attestation", tenantHost: "x-test-tenant" },
      ["apiHeaders.attestation is not a lowercase header name"],
    ],
    [
      { attestation: "x-test-attestation", tenantHost: "x test" },
      ["apiHeaders.tenantHost is not a lowercase header name"],
    ],
    [{ attestation: "x_test", tenantHost: "x-test-tenant" }, ["apiHeaders.attestation is not a lowercase header name"]],
    [
      { attestation: "x-test:a", tenantHost: "x-test-tenant" },
      ["apiHeaders.attestation is not a lowercase header name"],
    ],
    [{ attestation: "", tenantHost: "x-test-tenant" }, ["apiHeaders.attestation is not a lowercase header name"]],
    [{ attestation: "x-test-attestation" }, ["apiHeaders.tenantHost is not a lowercase header name"]],
    [{ attestation: 1, tenantHost: "x-test-tenant" }, ["apiHeaders.attestation is not a lowercase header name"]],
    [{ ...NAMES, extra: "x-more" }, ["apiHeaders.extra is not a header"]],
    [{ attestation: "x-same", tenantHost: "x-same" }, ["apiHeaders names must differ"]],
    ["x-test-attestation", ["apiHeaders must be an object"]],
    [null, ["apiHeaders must be an object"]],
  ])("refuses %j with invalid_api_headers and renders nothing", (apiHeaders, messages) => {
    const input = inputFor("tenant-a", { apiHeaders: apiHeaders as never });
    expect(renderRelease(input)).toEqual({
      ok: false,
      problems: messages.map((message) => ({ code: "invalid_api_headers", message })),
    });
    expect(renderPage(input, "/")).toMatchObject({ ok: false, problems: [{ code: "invalid_api_headers" }] });
  });
});

describe("browser runtime API client", () => {
  const location = { origin: "https://tenant-a.example", hostname: "tenant-a.example" };

  async function callAll(api: ReturnType<typeof pageApi>): Promise<void> {
    await api.getItems("events").catch(() => undefined);
    await api.formDefinition("visit").catch(() => undefined);
    await api.availability("visit", "2026-01-01").catch(() => undefined);
    await api.submitForm("visit", { name: "x" }).catch(() => undefined);
  }

  it("a payload without apiHeaders gets the inert client and makes no API call", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchFn);
    const payload = payloads(inputFor("tenant-a")).get("/index.html") as Pick<SitePayload, "apiHeaders">;
    const api = pageApi(payload, location);
    expect(api).toBe(INERT_API);
    await expect(api.formDefinition("visit")).rejects.toThrow("No API for this page");
    await callAll(api);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("a payload with apiHeaders calls the same-origin /api with exactly those header names", async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, headers: { ...(init.headers as Record<string, string>) } });
        return new Response(JSON.stringify({ content: [] }), { status: 200 });
      }),
    );
    const payload = payloads(inputFor("tenant-a", { apiHeaders: NAMES })).get("/index.html") as Pick<
      SitePayload,
      "apiHeaders"
    >;
    await callAll(pageApi(payload, location));
    expect(calls).toHaveLength(4);
    for (const call of calls) {
      expect(call.url.startsWith("https://tenant-a.example/api/")).toBe(true);
      const { ["Content-Type"]: _contentType, ...api } = call.headers;
      expect(api).toEqual({ "x-test-attestation": "local-browser", "x-test-tenant": "tenant-a.example" });
    }
  });
});
