/**
 * The SDK client sends exactly the header names its caller configures (`headerNames`, required, no default): the
 * attestation on every call, and the tenant selector only when `tenantHost` is set. The SDK source names no header.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { createCmsApiClient, type CmsApiClientConfig } from "../../src/client/cms-api-client.js";
import type { ApiHeaderNames } from "../../src/contracts/index.js";

/** Synthetic names: any API may define its own. */
const NAMES: ApiHeaderNames = { attestation: "x-test-attestation", tenantHost: "x-test-tenant" };

interface Recorded {
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body: string | undefined;
}

function recordingClient(extra: Partial<CmsApiClientConfig> = {}) {
  const requests: Recorded[] = [];
  const kinds: string[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requests.push({
      url,
      method: init?.method ?? "GET",
      headers: { ...(init?.headers as Record<string, string>) },
      body: init?.body as string | undefined,
    });
    if (url.includes("/submit")) return new Response(JSON.stringify({ id: "s1" }), { status: 201 });
    if (url.includes("/availability"))
      return new Response(JSON.stringify({ date: "2026-01-01", slots: [] }), { status: 200 });
    if (url.includes("/get-items")) return new Response(JSON.stringify({ content: [] }), { status: 200 });
    return new Response(JSON.stringify({ name: "visit", options: {} }), { status: 200 });
  }) as typeof fetch;
  const client = createCmsApiClient({
    baseUrl: "https://tenant-a.example",
    headerNames: NAMES,
    attestation: async ({ kind }) => {
      kinds.push(kind);
      return `token-${kind}`;
    },
    fetchFn,
    ...extra,
  });
  return { client, requests, kinds };
}

async function callAll(client: ReturnType<typeof createCmsApiClient>): Promise<void> {
  await client.getItems("agenda");
  await client.formDefinition("visit");
  await client.availability("visit", "2026-01-01");
  await client.submitForm("visit", { name: "x" });
}

describe("CmsApiClient header names", () => {
  it("every request carries exactly the configured names", async () => {
    const other: ApiHeaderNames = { attestation: "x-other-proof", tenantHost: "x-other-site" };
    const { client, requests } = recordingClient({ headerNames: other, tenantHost: "tenant-b.example" });
    await callAll(client);
    expect(requests).toHaveLength(4);
    for (const r of requests) {
      const { ["Content-Type"]: _contentType, ...api } = r.headers;
      expect(Object.keys(api).sort()).toEqual(["x-other-proof", "x-other-site"]);
      expect(api["x-other-site"]).toBe("tenant-b.example");
    }
    expect(requests.map((r) => r.headers["x-other-proof"])).toEqual([
      "token-read",
      "token-read",
      "token-read",
      "token-write",
    ]);
  });

  it("the SDK source names no API header", () => {
    const src = join(__dirname, "..", "..", "src");
    const hits = readdirSync(src, { recursive: true, encoding: "utf8" })
      .map((path) => join(src, path))
      .filter(
        (path) =>
          statSync(path).isFile() &&
          /x-client-|x-[a-z]+-(tenant|attestation|preview)/i.test(readFileSync(path, "utf8")),
      );
    expect(hits).toEqual([]);
  });
});

describe("CmsApiClient tenantHost", () => {
  it("with tenantHost every call sends the selector header and one attestation of its kind", async () => {
    const { client, requests, kinds } = recordingClient({ tenantHost: "tenant-b.example" });
    await callAll(client);
    expect(requests).toHaveLength(4);
    for (const r of requests) expect(r.headers["x-test-tenant"]).toBe("tenant-b.example");
    expect(kinds).toEqual(["read", "read", "read", "write"]);
  });

  it("without tenantHost, or with an empty one, no selector is sent and the requests equal the baseline", async () => {
    const baseline = recordingClient();
    await callAll(baseline.client);
    const empty = recordingClient({ tenantHost: "" });
    await callAll(empty.client);
    for (const r of [...baseline.requests, ...empty.requests]) {
      expect(Object.keys(r.headers)).not.toContain("x-test-tenant");
    }
    expect(empty.requests).toEqual(baseline.requests);
    expect(baseline.requests[0]?.headers).toEqual({
      "x-test-attestation": "token-read",
      "Content-Type": "application/json",
    });
    expect(baseline.requests[1]?.headers).toEqual({ "x-test-attestation": "token-read" });
  });

  it("the selector is the option verbatim, never derived from baseUrl, and changes nothing else", async () => {
    const plain = recordingClient();
    const selected = recordingClient({ tenantHost: "tenant-b.example" });
    await callAll(plain.client);
    await callAll(selected.client);
    selected.requests.forEach((r, i) => {
      const { ["x-test-tenant"]: selector, ...rest } = r.headers;
      expect(selector).toBe("tenant-b.example");
      expect(rest).toEqual(plain.requests[i]?.headers);
      expect(r.url).toBe(plain.requests[i]?.url);
      expect(r.body).toBe(plain.requests[i]?.body);
    });
  });
});
