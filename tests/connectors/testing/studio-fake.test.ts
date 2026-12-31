import { describe, expect, it } from "vitest";
import { CONNECTOR_ERROR_CODES, LIST_PAGE_SIZE_DEFAULT } from "../../../src/connectors/index.js";
import {
  STUDIO_FAKE_SCENARIOS,
  createStudioFake,
  createStudioFakeList,
} from "../../../src/connectors/testing/index.js";
import { referenceManifest } from "./reference-port.js";

describe("createStudioFake", () => {
  it("answers in call order, repeats the last answer and records the calls", async () => {
    const fake = createStudioFake();
    expect(await fake.fetch("/a", { method: "POST", body: "{}" })).toMatchObject({ kind: "ok", status: 200 });
    expect(await fake.fetch("/b")).toMatchObject({ kind: "ok", body: { items: expect.any(Array) } });
    expect(await fake.fetch("/c")).toMatchObject({ body: { items: expect.any(Array) } });
    expect(fake.calls).toEqual([{ path: "/a", init: { method: "POST", body: "{}" } }, { path: "/b" }, { path: "/c" }]);
  });

  it("scripts every scenario and clears the calls", async () => {
    expect(STUDIO_FAKE_SCENARIOS).toEqual([
      "ok",
      ...CONNECTOR_ERROR_CODES.filter(
        (code) =>
          code !== "rejected" && code !== "timeout" && code !== "invalid_output" && code !== "permission_denied",
      ),
    ]);
    const fake = createStudioFake();
    await fake.fetch("/a");
    fake.script("invalid_key");
    expect(fake.calls).toEqual([]);
    expect(await fake.fetch("/a")).toEqual({ kind: "invalid", status: 401 });
    fake.script("unreachable");
    expect(await fake.fetch("/a")).toEqual({ kind: "network" });
    fake.script("unreachable", 1);
    expect(await fake.fetch("/a")).toEqual({ kind: "timeout" });
    fake.script("unreachable", 99);
    expect(await fake.fetch("/a")).toEqual({ kind: "network" });
  });

  it("counts the variants of a scenario and covers errors with a JSON body and every transport failure", async () => {
    const fake = createStudioFake();
    expect(STUDIO_FAKE_SCENARIOS.map((scenario) => fake.variants(scenario))).toEqual([1, 2, 2, 2, 5, 3]);
    fake.script("invalid_key", 1);
    expect(await fake.fetch("/a")).toMatchObject({ kind: "ok", status: 401 });
    const kinds = [];
    for (let variant = 0; variant < 3; variant += 1) {
      fake.script("provider_error", variant);
      kinds.push((await fake.fetch("/a")).kind);
    }
    expect(kinds).toEqual(["invalid", "ok", "too_large"]);
  });

  it("takes scripted answers from the options and answers a network error when a script is empty", async () => {
    const fake = createStudioFake({ answers: { rate_limited: [[{ kind: "timeout" }]], provider_error: [[]] } });
    fake.script("rate_limited");
    expect(await fake.fetch("/a")).toEqual({ kind: "timeout" });
    fake.script("provider_error");
    expect(await fake.fetch("/a")).toEqual({ kind: "network" });
  });

  it("builds a synthetic context from a manifest and lists its credential values as sensitive", () => {
    const fake = createStudioFake({ sensitive: ["extra"] });
    const ctx = fake.context(referenceManifest);
    expect(ctx.settings).toEqual({ endpoint: "synthetic-endpoint" });
    expect(ctx.credentials).toEqual({
      publicKey: "synthetic-secret-publicKey",
      privateKey: "synthetic-secret-privateKey",
    });
    expect(ctx.fetch).toBe(fake.fetch);
    expect(fake.sensitive).toEqual([
      "synthetic-token",
      "extra",
      "synthetic-secret-publicKey",
      "synthetic-secret-privateKey",
    ]);
    expect(createStudioFake().context()).toMatchObject({ settings: {}, credentials: {} });
  });

  it("gives every field type a synthetic value", () => {
    const ctx = createStudioFake().context({
      settings: [
        { key: "label", label: "L", type: "text", required: false },
        { key: "size", label: "S", type: "integer", required: false },
        { key: "mode", label: "M", type: "select", required: false, options: ["a", "b"] },
      ],
      credentials: [],
    });
    expect(ctx.settings).toEqual({ label: "synthetic-label", size: 1, mode: "a" });
  });
});

describe("createStudioFakeList", () => {
  it("pages with the default size, lowers a larger size and ends without a token", async () => {
    const list = createStudioFakeList(120);
    const first = await list({});
    expect(first.items).toHaveLength(LIST_PAGE_SIZE_DEFAULT);
    expect(first).toMatchObject({ nextPageToken: "50", totalSize: 120 });
    const wide = await list({ pageSize: 1000 });
    expect(wide.items).toHaveLength(100);
    const last = await list({ pageSize: 100, pageToken: "100" });
    expect(last.items).toHaveLength(20);
    expect(last.nextPageToken).toBeUndefined();
    expect((await createStudioFakeList(0)({})).items).toEqual([]);
  });
});
