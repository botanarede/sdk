import { describe, expect, it } from "vitest";
import { CONNECTOR_CONTRACT_VERSION } from "../../../src/connectors/index.js";
import type { ConnectorContext, StudioSystemPort } from "../../../src/connectors/index.js";
import { createStudioFake, createStudioFakeList, runConformance } from "../../../src/connectors/testing/index.js";
import type { ConformanceReport } from "../../../src/connectors/testing/index.js";
import { referenceManifest, referencePort } from "./reference-port.js";

const failed = (report: ConformanceReport): string[] =>
  report.checks.filter((entry) => !entry.ok).map((entry) => entry.name);

const run = (port: StudioSystemPort, manifest = referenceManifest) =>
  runConformance(port, createStudioFake(), { manifest });

describe("runConformance with a correct port", () => {
  it("is green against the studio fake", async () => {
    const report = await run(referencePort);
    expect(failed(report)).toEqual([]);
    expect(report.passed).toBe(true);
    expect(report.checks.map((entry) => entry.name)).toEqual([
      "manifest is valid",
      "contract version matches",
      "capabilities are in the catalogue",
      "capabilities have no duplicate id",
      "testRead maps ok",
      "testRead maps invalid_key",
      "testRead maps invalid_key_format",
      "testRead maps rate_limited",
      "testRead maps unreachable",
      "testRead maps provider_error",
      "testRead never throws",
      "results carry no credential value",
      "requests name a path only",
    ]);
  });

  it("uses a default fake and accepts catalogue capabilities", async () => {
    const report = await runConformance({ ...referencePort, capabilities: () => ["studio.sessions.list"] });
    expect(failed(report)).toEqual(["manifest is valid", "contract version matches"]);
    expect(report.checks[0]?.detail).toBe("no manifest supplied");
    const withManifest = await runConformance(
      { ...referencePort, capabilities: () => ["studio.sessions.list"] },
      undefined,
      {
        manifest: { ...referenceManifest, capabilities: ["studio.sessions.list"] },
      },
    );
    expect(withManifest.passed).toBe(true);
  });

  it("follows scripted answers for an adapter whose provider answers differently", async () => {
    const fake = createStudioFake({
      answers: {
        ok: [
          { kind: "ok", status: 200, body: { token: "other-token" } },
          { kind: "ok", status: 200, body: { items: [{}, {}] } },
        ],
      },
      expectedCount: 2,
      sensitive: ["other-token"],
    });
    expect(failed(await runConformance(referencePort, fake, { manifest: referenceManifest }))).toEqual([]);
  });
});

describe("runConformance names the broken behaviour", () => {
  it("reports a port that throws", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      testRead: (ctx) =>
        ctx.credentials["privateKey"] ? Promise.reject(new Error("boom")) : referencePort.testRead(ctx),
    };
    const report = await run(port);
    expect(failed(report)).toContain("testRead never throws");
    expect(report.checks.find((entry) => entry.name === "testRead never throws")?.detail).toBe(
      "threw for: ok, invalid_key, invalid_key_format, rate_limited, unreachable, provider_error",
    );
    expect(report.passed).toBe(false);
  });

  it("does not echo a thrown message", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      testRead: () => Promise.reject(new Error("synthetic-secret-privateKey")),
    };
    expect(JSON.stringify(await run(port))).not.toContain("synthetic-secret-privateKey");
  });

  it("reports a capability outside the catalogue", async () => {
    const report = await run({ ...referencePort, capabilities: () => ["studio.refunds.create"] });
    expect(failed(report)).toEqual(["capabilities are in the catalogue"]);
    expect(report.checks[2]?.detail).toBe("not in the catalogue: studio.refunds.create");
  });

  it("reports a manifest capability outside the catalogue", async () => {
    const report = await run(referencePort, { ...referenceManifest, capabilities: ["studio.refunds.create"] });
    expect(failed(report)).toEqual(["capabilities are in the catalogue"]);
  });

  it("reports a duplicate capability id", async () => {
    const report = await run({
      ...referencePort,
      capabilities: () => ["studio.sessions.list", "studio.sessions.list"],
    });
    expect(failed(report)).toContain("capabilities have no duplicate id");
  });

  it("reports a wrong contract version", async () => {
    const report = await run(referencePort, { ...referenceManifest, contract: CONNECTOR_CONTRACT_VERSION + 1 });
    expect(failed(report)).toEqual(["contract version matches"]);
    expect(report.checks[1]?.detail).toBe(
      `declared ${CONNECTOR_CONTRACT_VERSION + 1}, expected ${CONNECTOR_CONTRACT_VERSION}`,
    );
  });

  it("reports an invalid manifest", async () => {
    const report = await run(referencePort, { ...referenceManifest, adapterId: "Bad Id" });
    expect(failed(report)).toEqual(["manifest is valid"]);
  });

  it("reports a credential value in a result, by scenario and never by value", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      async testRead(ctx) {
        const result = await referencePort.testRead(ctx);
        return result.kind === "provider_error"
          ? ({ kind: "provider_error", message: String(ctx.credentials["privateKey"]) } as unknown as typeof result)
          : result;
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual(["results carry no credential value"]);
    expect(JSON.stringify(report)).not.toContain("synthetic-secret");
    expect(report.checks.at(-2)?.detail).toBe("credential value in: provider_error");
  });

  it("reports a scripted token in a result", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      async testRead(ctx) {
        const login = await ctx.fetch("/session", { method: "POST" });
        const token = (login.kind === "ok" ? (login.body as { token: string }).token : "") || "none";
        return { kind: "ok", count: 3, token } as never;
      },
    };
    expect(failed(await run(port))).toContain("results carry no credential value");
  });

  it("reports a wrong mapping and a wrong count", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      async testRead(ctx) {
        const result = await referencePort.testRead(ctx);
        if (result.kind === "ok") return { kind: "ok", count: result.count + 1 };
        return result.kind === "rate_limited" ? { kind: "provider_error" } : result;
      },
    };
    expect(failed(await run(port))).toEqual(["testRead maps ok", "testRead maps rate_limited"]);
  });

  it("reports a request that names a host instead of a path", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      async testRead(ctx: ConnectorContext) {
        const result = await referencePort.testRead(ctx);
        await ctx.fetch("//other.example/items");
        return result;
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual(["requests name a path only"]);
  });

  it.each(["https://other.example/items", "items", "/items#frag"])("refuses the path %s", async (path) => {
    const port: StudioSystemPort = {
      ...referencePort,
      async testRead(ctx: ConnectorContext) {
        const result = await referencePort.testRead(ctx);
        await ctx.fetch(path);
        return result;
      },
    };
    expect(failed(await run(port))).toEqual(["requests name a path only"]);
  });

  it("reports capabilities() that throws", async () => {
    const report = await run({
      ...referencePort,
      capabilities: () => {
        throw new Error("nope");
      },
    });
    expect(failed(report)).toEqual(["capabilities are in the catalogue"]);
  });
});

describe("list checks", () => {
  it("are green against the fake list function", async () => {
    const report = await runConformance(referencePort, createStudioFake(), {
      manifest: referenceManifest,
      lists: [{ name: "sessions", list: createStudioFakeList(250) }],
    });
    expect(failed(report)).toEqual([]);
    expect(report.checks.slice(-2).map((entry) => entry.name)).toEqual([
      "list sessions lowers a page size above 100",
      "list sessions gives the last page no nextPageToken",
    ]);
  });

  it("walk a list of exactly one page and an empty list", async () => {
    for (const total of [0, 100]) {
      const report = await runConformance(referencePort, undefined, {
        manifest: referenceManifest,
        lists: [{ name: "sessions", list: createStudioFakeList(total) }],
      });
      expect(failed(report)).toEqual([]);
    }
  });

  it("are red against a list that does not lower a page size above 100", async () => {
    const unbounded = async (input: { pageSize?: number }) => ({
      items: Array.from({ length: input.pageSize ?? 50 }, (_, index) => ({ id: String(index) })),
    });
    const report = await runConformance(referencePort, undefined, {
      manifest: referenceManifest,
      lists: [{ name: "sessions", list: unbounded }],
    });
    expect(failed(report)).toEqual(["list sessions lowers a page size above 100"]);
    expect(report.checks.at(-2)?.detail).toBe("1000 items returned");
  });

  it("are red against a list whose last page carries a nextPageToken", async () => {
    const report = await runConformance(referencePort, undefined, {
      manifest: referenceManifest,
      lists: [
        {
          name: "sessions",
          list: async (input) => ({ items: [{ id: "a" }], nextPageToken: `${input.pageToken ?? ""}x` }),
        },
      ],
    });
    expect(failed(report)).toEqual(["list sessions gives the last page no nextPageToken"]);
    expect(report.checks.at(-1)?.detail).toBe("no last page within 1000 pages");
  });

  it("are red against a repeating token, an empty page with a token and a malformed page", async () => {
    const cases: [string, () => Promise<unknown>, string][] = [
      ["repeat", async () => ({ items: [{ id: "a" }], nextPageToken: "same" }), "a nextPageToken repeats"],
      ["empty", async () => ({ items: [], nextPageToken: "more" }), "an empty page carries a nextPageToken"],
      [
        "empty token",
        async () => ({ items: [{ id: "a" }], nextPageToken: "" }),
        "output does not follow the list shape",
      ],
      ["not a page", async () => ({ rows: [] }), "output does not follow the list shape"],
    ];
    for (const [name, list, detail] of cases) {
      const report = await runConformance(referencePort, undefined, {
        manifest: referenceManifest,
        lists: [{ name, list: list as never }],
      });
      expect(report.checks.at(-1)).toEqual({
        name: `list ${name} gives the last page no nextPageToken`,
        ok: false,
        detail,
      });
    }
  });

  it("report a list that throws without its message", async () => {
    const report = await runConformance(referencePort, undefined, {
      manifest: referenceManifest,
      lists: [{ name: "sessions", list: () => Promise.reject(new Error("synthetic-secret-privateKey")) }],
    });
    expect(failed(report)).toEqual([
      "list sessions lowers a page size above 100",
      "list sessions gives the last page no nextPageToken",
    ]);
    expect(JSON.stringify(report)).not.toContain("synthetic-secret");
  });
});
