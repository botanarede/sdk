/**
 * The SDK client declares the visitor tenant selector
 * `x-api-tenant-host` only when `tenantHost` is set.
 */
import { describe, it, expect } from "vitest";
import { createCmsApiClient, type CmsApiClientConfig } from "../../src/client/cms-api-client.js";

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

describe("CmsApiClient tenantHost", () => {
  it("with tenantHost every call sends x-api-tenant-host and one attestation of its kind", async () => {
    const { client, requests, kinds } = recordingClient({ tenantHost: "tenant-b.example" });
    await callAll(client);
    expect(requests).toHaveLength(4);
    for (const r of requests) expect(r.headers["x-api-tenant-host"]).toBe("tenant-b.example");
    expect(kinds).toEqual(["read", "read", "read", "write"]);
  });

  it("without tenantHost, or with an empty one, no selector is sent and the requests equal the baseline", async () => {
    const baseline = recordingClient();
    await callAll(baseline.client);
    const empty = recordingClient({ tenantHost: "" });
    await callAll(empty.client);
    for (const r of [...baseline.requests, ...empty.requests]) {
      expect(Object.keys(r.headers)).not.toContain("x-api-tenant-host");
    }
    expect(empty.requests).toEqual(baseline.requests);
    expect(baseline.requests[0]?.headers).toEqual({
      "x-client-attestation": "token-read",
      "Content-Type": "application/json",
    });
    expect(baseline.requests[1]?.headers).toEqual({ "x-client-attestation": "token-read" });
  });

  it("the selector is the option verbatim, never derived from baseUrl, and changes nothing else", async () => {
    const plain = recordingClient();
    const selected = recordingClient({ tenantHost: "tenant-b.example" });
    await callAll(plain.client);
    await callAll(selected.client);
    selected.requests.forEach((r, i) => {
      const { ["x-api-tenant-host"]: selector, ...rest } = r.headers;
      expect(selector).toBe("tenant-b.example");
      expect(rest).toEqual(plain.requests[i]?.headers);
      expect(r.url).toBe(plain.requests[i]?.url);
      expect(r.body).toBe(plain.requests[i]?.body);
    });
  });
});
