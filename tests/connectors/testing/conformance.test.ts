import { describe, expect, it } from "vitest";
import { CONNECTOR_CONTRACT_VERSION } from "../../../src/connectors/index.js";
import type { ConnectorContext, StudioSystemPort } from "../../../src/connectors/index.js";
import { createStudioFake, createStudioFakeList, runConformance } from "../../../src/connectors/testing/index.js";
import type { ConformanceListSubject, ConformanceReport } from "../../../src/connectors/testing/index.js";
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
      "port and manifest declare the same capabilities",
      "capabilities have no duplicate id",
      "fake context can be built",
      "testRead maps ok",
      "testRead maps invalid_key",
      "testRead maps invalid_key_format",
      "testRead maps rate_limited",
      "testRead maps unreachable",
      "testRead maps provider_error",
      "testRead settles within the timeout",
      "testRead never throws",
      "results carry no credential value",
      "requests name a path only",
    ]);
  });

  it("uses a default fake and accepts catalogue capabilities", async () => {
    const report = await runConformance({ ...referencePort, capabilities: () => ["studio.sessions.list"] });
    expect(failed(report)).toEqual([
      "manifest is valid",
      "contract version matches",
      "port and manifest declare the same capabilities",
    ]);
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
          [
            { kind: "ok", status: 200, body: { token: "other-token" } },
            { kind: "ok", status: 200, body: { items: [{}, {}] } },
          ],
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
      "threw for: ok (variant 1), invalid_key (variant 1), invalid_key (variant 2), invalid_key_format (variant 1), " +
        "invalid_key_format (variant 2), rate_limited (variant 1), rate_limited (variant 2), unreachable (variant 1), " +
        "unreachable (variant 2), unreachable (variant 3), unreachable (variant 4), unreachable (variant 5), " +
        "provider_error (variant 1), provider_error (variant 2), provider_error (variant 3)",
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
    expect(failed(report)).toEqual([
      "capabilities are in the catalogue",
      "port and manifest declare the same capabilities",
    ]);
    expect(report.checks[2]?.detail).toBe("not in the catalogue: studio.refunds.create");
  });

  it("reports a manifest capability outside the catalogue", async () => {
    const report = await run(referencePort, { ...referenceManifest, capabilities: ["studio.refunds.create"] });
    expect(failed(report)).toEqual([
      "capabilities are in the catalogue",
      "port and manifest declare the same capabilities",
    ]);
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
    expect(failed(report)).toEqual(["testRead maps provider_error", "results carry no credential value"]);
    expect(JSON.stringify(report)).not.toContain("synthetic-secret");
    expect(report.checks.at(-2)?.detail).toBe(
      "credential value or unserialisable result in: provider_error (variant 1), provider_error (variant 2), provider_error (variant 3)",
    );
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

  it.each(["https://other.example/items", "items", "/items#frag", "/\\other.example/items", "/ok path"])(
    "refuses the path %s",
    async (path) => {
      const port: StudioSystemPort = {
        ...referencePort,
        async testRead(ctx: ConnectorContext) {
          const result = await referencePort.testRead(ctx);
          await ctx.fetch(path);
          return result;
        },
      };
      expect(failed(await run(port))).toEqual(["requests name a path only"]);
    },
  );

  it("reports a port that ignores the status of an error answer that has a JSON body", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      async testRead({ fetch }) {
        const login = await fetch("/session", { method: "POST" });
        if (login.kind === "invalid") return { kind: login.status === 401 ? "invalid_key" : "provider_error" };
        return login.kind === "ok" ? { kind: "ok", count: 3 } : { kind: "unreachable" };
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual([
      "testRead maps invalid_key",
      "testRead maps invalid_key_format",
      "testRead maps rate_limited",
      "testRead maps unreachable",
      "testRead maps provider_error",
    ]);
    expect(report.checks.find((entry) => entry.name === "testRead maps invalid_key")?.detail).toBe(
      "unexpected result for variant 2",
    );
  });

  it.each(["timeout", "redirect", "too_large"])("reports a port that throws on a %s transport answer", async (kind) => {
    const throwing: StudioSystemPort = {
      ...referencePort,
      async testRead({ fetch }) {
        const login = await fetch("/session", { method: "POST" });
        if (login.kind === kind) throw new Error("unhandled transport answer");
        return { kind: "unreachable" };
      },
    };
    const report = await run(throwing);
    expect(report.checks.find((entry) => entry.name === "testRead never throws")?.ok).toBe(false);
  });

  it("reports a result that carries extra keys and one that cannot be serialised", async () => {
    const extra: StudioSystemPort = {
      ...referencePort,
      async testRead(ctx) {
        return { ...(await referencePort.testRead(ctx)), note: "provider said no" } as never;
      },
    };
    expect(failed(await run(extra))).toContain("testRead maps invalid_key");
    const big: StudioSystemPort = {
      ...referencePort,
      testRead: async () => ({ kind: "provider_error", value: 1n }) as never,
    };
    const report = await run(big);
    expect(failed(report)).toContain("results carry no credential value");
  });

  it("reports a testRead that never resolves as a timeout, not a hang and not a throw", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      testRead: (ctx) => (ctx.credentials["privateKey"] ? new Promise(() => undefined) : referencePort.testRead(ctx)),
    };
    const started = Date.now();
    const report = await runConformance(port, createStudioFake(), { manifest: referenceManifest, timeoutMs: 100 });
    // One wait, not one per variant (15 variants would take 1500 ms).
    expect(Date.now() - started).toBeLessThan(1000);
    expect(failed(report)).toEqual([
      "testRead maps ok",
      "testRead maps invalid_key",
      "testRead maps invalid_key_format",
      "testRead maps rate_limited",
      "testRead maps unreachable",
      "testRead maps provider_error",
      "testRead settles within the timeout",
    ]);
    const stuck = report.checks.find((entry) => entry.name === "testRead settles within the timeout");
    expect(stuck?.detail).toBe("no answer after 100 ms for: ok (variant 1); later variants not run");
    expect(report.checks.find((entry) => entry.name === "testRead maps ok")?.detail).toBe("timed out for variant 1");
  });

  it("reports a synchronous throw as a throw, not a timeout", async () => {
    const port: StudioSystemPort = {
      ...referencePort,
      testRead: () => {
        throw new Error("synthetic-secret-privateKey");
      },
    };
    const report = await run(port);
    expect(failed(report)).toContain("testRead never throws");
    expect(failed(report)).not.toContain("testRead settles within the timeout");
    expect(JSON.stringify(report)).not.toContain("synthetic-secret");
  });

  it("reports a fake whose context() fails as its own check, not as a throw", async () => {
    const fake = createStudioFake();
    const broken = {
      ...fake,
      context: () => {
        throw new Error("synthetic context failure");
      },
    };
    const report = await runConformance(referencePort, broken, { manifest: referenceManifest });
    expect(failed(report)).toContain("fake context can be built");
    expect(failed(report)).not.toContain("testRead never throws");
    expect(report.checks.find((entry) => entry.name === "testRead maps ok")?.detail).toBe(
      "context failed for variant 1",
    );
    expect(JSON.stringify(report)).not.toContain("synthetic context failure");
  });

  it("reports a port and manifest that declare different capabilities", async () => {
    const report = await run(
      { ...referencePort, capabilities: () => ["studio.sessions.list"] },
      { ...referenceManifest, capabilities: ["studio.plans.list"] },
    );
    expect(failed(report)).toEqual(["port and manifest declare the same capabilities"]);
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

  it("are red against a list of 100 items or fewer that ignores the page size", async () => {
    const ignoring = async () => ({ items: Array.from({ length: 50 }, (_, index) => ({ id: String(index) })) });
    const report = await runConformance(referencePort, undefined, {
      manifest: referenceManifest,
      lists: [{ name: "sessions", list: ignoring }],
    });
    expect(failed(report)).toEqual(["list sessions lowers a page size above 100"]);
    expect(report.checks.at(-2)?.detail).toBe("a page size of 1 returned 50 items");
  });

  it("are red against a small list whose page size probe is malformed", async () => {
    const list = async (input: { pageSize?: number }) =>
      input.pageSize === 1 ? ({ rows: [] } as never) : { items: [{ id: "a" }] };
    const report = await runConformance(referencePort, undefined, {
      manifest: referenceManifest,
      lists: [{ name: "sessions", list }],
    });
    expect(report.checks.at(-2)).toEqual({
      name: "list sessions lowers a page size above 100",
      ok: false,
      detail: "output does not follow the list shape",
    });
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

describe("the timeout check covers list calls", () => {
  const never = () => new Promise<never>(() => undefined);
  const lowered = "list sessions lowers a page size above 100";
  const ends = "list sessions gives the last page no nextPageToken";

  const runList = (list: ConformanceListSubject["list"]) =>
    runConformance(referencePort, createStudioFake(), {
      manifest: referenceManifest,
      lists: [{ name: "sessions", list }],
      timeoutMs: 20,
    });

  it("is red for a list call that never resolves, calls it once and never hangs", async () => {
    let calls = 0;
    const report = await runList(() => {
      calls += 1;
      return never();
    });
    expect(failed(report)).toEqual(["testRead settles within the timeout", lowered, ends]);
    expect(report.checks.find((entry) => entry.name === "testRead settles within the timeout")?.detail).toBe(
      "no answer after 20 ms for: list sessions",
    );
    expect(report.checks.at(-1)?.detail).toBe("no answer after 20 ms");
    expect(calls).toBe(1);
  });

  it("is red for a list that hangs on the page-size probe or on a later page", async () => {
    const full = createStudioFakeList(250);
    const probe = await runList((input) => (input.pageSize === 1 ? never() : full(input)));
    expect(failed(probe)).toEqual(["testRead settles within the timeout", lowered, ends]);
    const later = await runList((input) => (input.pageToken === undefined ? full(input) : never()));
    expect(failed(later)).toEqual(["testRead settles within the timeout", ends]);
  });

  it("names the port and the list when both hang", async () => {
    const report = await runConformance({ ...referencePort, testRead: never }, createStudioFake(), {
      manifest: referenceManifest,
      lists: [{ name: "sessions", list: never }],
      timeoutMs: 20,
    });
    expect(report.checks.find((entry) => entry.name === "testRead settles within the timeout")?.detail).toBe(
      "no answer after 20 ms for: ok (variant 1); later variants not run; list sessions",
    );
  });
});
