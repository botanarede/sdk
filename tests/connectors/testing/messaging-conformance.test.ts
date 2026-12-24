import { describe, expect, it } from "vitest";
import { CONNECTOR_CONTRACT_VERSION } from "../../../src/connectors/index.js";
import type { MessagingChannelPort } from "../../../src/connectors/index.js";
import { createMessagingFake, runMessagingConformance } from "../../../src/connectors/testing/index.js";
import type { ConformanceReport } from "../../../src/connectors/testing/index.js";
import { messagingReferenceManifest, messagingReferencePort } from "./messaging-reference-port.js";

const failed = (report: ConformanceReport): string[] =>
  report.checks.filter((entry) => !entry.ok).map((entry) => entry.name);

const detail = (report: ConformanceReport, name: string) => report.checks.find((entry) => entry.name === name)?.detail;

const run = (port: MessagingChannelPort, manifest = messagingReferenceManifest) =>
  runMessagingConformance(port, { manifest });

describe("runMessagingConformance with a correct port", () => {
  it("is green against the messaging fake", async () => {
    const report = await run(messagingReferencePort);
    expect(failed(report)).toEqual([]);
    expect(report.passed).toBe(true);
    expect(report.checks.map((entry) => entry.name)).toEqual([
      "manifest is valid",
      "contract version matches",
      "manifest names the messaging port",
      "capabilities are in the catalogue",
      "port and manifest declare the same capabilities",
      "capabilities have no duplicate id",
      "fake context can be built",
      "testSend maps sent",
      "testSend maps invalid_key",
      "testSend maps rate_limited",
      "testSend maps unreachable",
      "testSend maps provider_error",
      "testSend maps rejected",
      "testSend settles within the timeout",
      "testSend never throws",
      "results carry no credential value or recipient",
      "requests name a path only",
      "parse never throws",
      "parse returns a summary",
      "parse counts only the own account",
    ]);
  });

  it("accepts catalogue capabilities and reports a missing manifest by name", async () => {
    const port = { ...messagingReferencePort, capabilities: () => ["messaging.messages.create"] };
    const report = await runMessagingConformance(port);
    expect(failed(report)).toEqual([
      "manifest is valid",
      "contract version matches",
      "manifest names the messaging port",
      "port and manifest declare the same capabilities",
    ]);
    expect(report.checks[0]?.detail).toBe("no manifest supplied");
    const withManifest = await run(port, {
      ...messagingReferenceManifest,
      capabilities: ["messaging.messages.create"],
    });
    expect(withManifest.passed).toBe(true);
  });

  it("follows scripted answers and inbound cases for an adapter whose provider differs", async () => {
    const fake = createMessagingFake({
      answers: { sent: [[{ kind: "ok", status: 200, body: { id: "other-id" } }]] },
      sensitive: ["other-token"],
      inbound: [
        { name: "own", body: { account: "synthetic-account" }, expected: { messageIds: [], statusUpdates: 0 } },
      ],
    });
    const report = await runMessagingConformance(messagingReferencePort, {
      manifest: messagingReferenceManifest,
      fake,
    });
    expect(failed(report)).toEqual([]);
  });
});

describe("runMessagingConformance names the broken behaviour", () => {
  it("reports a port that throws, without echoing the message", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      testSend: () => Promise.reject(new Error("synthetic-secret-accessToken")),
    };
    const report = await run(port);
    expect(failed(report)).toContain("testSend never throws");
    expect(detail(report, "testSend never throws")).toMatch(
      /^threw for: sent \(variant 1\), invalid_key \(variant 1\)/,
    );
    expect(report.passed).toBe(false);
    expect(JSON.stringify(report)).not.toContain("synthetic-secret");
  });

  it("reports a testSend that never resolves as a timeout, not a hang and not a throw", async () => {
    const port: MessagingChannelPort = { ...messagingReferencePort, testSend: () => new Promise(() => undefined) };
    const started = Date.now();
    const report = await runMessagingConformance(port, { manifest: messagingReferenceManifest, timeoutMs: 100 });
    // One wait, not one per variant (14 variants would take 1400 ms).
    expect(Date.now() - started).toBeLessThan(1000);
    expect(failed(report)).toContain("testSend settles within the timeout");
    expect(failed(report)).not.toContain("testSend never throws");
    expect(detail(report, "testSend settles within the timeout")).toBe(
      "no answer after 100 ms for: sent (variant 1); later variants not run",
    );
    expect(detail(report, "testSend maps sent")).toBe("timed out for variant 1");
  });

  it("reports a synchronous throw as a throw", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      testSend: () => {
        throw new Error("nope");
      },
    };
    const report = await run(port);
    expect(failed(report)).toContain("testSend never throws");
    expect(failed(report)).not.toContain("testSend settles within the timeout");
  });

  it("reports a fake whose context() fails as its own check, not as a throw", async () => {
    const fake = {
      ...createMessagingFake(),
      context: () => {
        throw new Error("synthetic context failure");
      },
    };
    const report = await runMessagingConformance(messagingReferencePort, {
      manifest: messagingReferenceManifest,
      fake,
    });
    expect(failed(report)).toContain("fake context can be built");
    expect(failed(report)).toContain("parse never throws");
    expect(failed(report)).not.toContain("testSend never throws");
    expect(detail(report, "parse never throws")).toBe("context() failed");
    expect(JSON.stringify(report)).not.toContain("synthetic context failure");
  });

  it("reports a capability outside the messaging catalogue, and one from the studio catalogue", async () => {
    for (const id of ["messaging.refunds.create", "studio.sessions.list"]) {
      const report = await run({ ...messagingReferencePort, capabilities: () => [id] });
      expect(failed(report)).toEqual([
        "capabilities are in the catalogue",
        "port and manifest declare the same capabilities",
      ]);
      expect(detail(report, "capabilities are in the catalogue")).toBe(`not in the catalogue: ${id}`);
    }
  });

  it("reports a duplicate capability id and a throwing capabilities()", async () => {
    const id = "messaging.media.get";
    const duplicate = await run({ ...messagingReferencePort, capabilities: () => [id, id] });
    expect(failed(duplicate)).toContain("capabilities have no duplicate id");
    const throwing = await run({
      ...messagingReferencePort,
      capabilities: () => {
        throw new Error("nope");
      },
    });
    expect(failed(throwing)).toEqual(["capabilities are in the catalogue"]);
  });

  it("reports a wrong port, a wrong contract version and an invalid manifest", async () => {
    expect(failed(await run(messagingReferencePort, { ...messagingReferenceManifest, port: "studio" }))).toEqual([
      "manifest names the messaging port",
    ]);
    const wrongContract = await run(messagingReferencePort, {
      ...messagingReferenceManifest,
      contract: CONNECTOR_CONTRACT_VERSION + 1,
    });
    expect(failed(wrongContract)).toEqual(["contract version matches"]);
    expect(failed(await run(messagingReferencePort, { ...messagingReferenceManifest, adapterId: "Bad Id" }))).toEqual([
      "manifest is valid",
    ]);
  });

  it("reports a credential value in a result, by scenario and never by value", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      async testSend(ctx, input) {
        const result = await messagingReferencePort.testSend(ctx, input);
        return result.kind === "rejected"
          ? ({ kind: "rejected", message: String(ctx.credentials["accessToken"]) } as unknown as typeof result)
          : result;
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual(["testSend maps rejected", "results carry no credential value or recipient"]);
    expect(detail(report, "results carry no credential value or recipient")).toBe(
      "credential value, recipient or unserialisable result in: rejected (variant 1), rejected (variant 2)",
    );
    expect(JSON.stringify(report)).not.toContain("synthetic-secret");
  });

  it("reports the recipient in a result, never by value", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      async testSend(ctx, input) {
        const result = await messagingReferencePort.testSend(ctx, input);
        return result.kind === "sent" ? ({ kind: "sent", to: input.to } as unknown as typeof result) : result;
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual(["testSend maps sent", "results carry no credential value or recipient"]);
    expect(JSON.stringify(report)).not.toContain("synthetic-recipient");
  });

  it("reports an unserialisable result", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      testSend: async () => ({ kind: "unreachable", value: 1n }) as never,
    };
    expect(failed(await run(port))).toContain("results carry no credential value or recipient");
  });

  it("reports a scripted token in a result", async () => {
    const fake = createMessagingFake({
      answers: { sent: [[{ kind: "ok", status: 200, body: { id: "synthetic-message-id" } }]] },
      sensitive: ["synthetic-message-id"],
    });
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      async testSend({ fetch }) {
        const sent = await fetch("/messages", { method: "POST" });
        return { kind: "sent", id: sent.kind === "ok" ? (sent.body as { id: string }).id : "" } as never;
      },
    };
    const report = await runMessagingConformance(port, { manifest: messagingReferenceManifest, fake });
    expect(failed(report)).toContain("results carry no credential value or recipient");
  });

  it("reports a wrong mapping and extra keys", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      async testSend(ctx, input) {
        const result = await messagingReferencePort.testSend(ctx, input);
        if (result.kind === "rate_limited") return { kind: "provider_error" };
        return result.kind === "unreachable" ? ({ ...result, note: "provider said no" } as never) : result;
      },
    };
    expect(failed(await run(port))).toEqual(["testSend maps rate_limited", "testSend maps unreachable"]);
  });

  it("reports a port that ignores the status of an error answer that has a JSON body", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      async testSend({ fetch }) {
        const sent = await fetch("/messages", { method: "POST" });
        if (sent.kind === "invalid") return { kind: sent.status === 401 ? "invalid_key" : "provider_error" };
        return sent.kind === "ok" ? { kind: "sent" } : { kind: "unreachable" };
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual([
      "testSend maps invalid_key",
      "testSend maps rate_limited",
      "testSend maps unreachable",
      "testSend maps provider_error",
      "testSend maps rejected",
    ]);
    expect(detail(report, "testSend maps invalid_key")).toBe("unexpected result for variant 2");
  });

  it.each(["timeout", "redirect", "too_large"])("reports a port that throws on a %s transport answer", async (kind) => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      async testSend({ fetch }) {
        const sent = await fetch("/messages", { method: "POST" });
        if (sent.kind === kind) throw new Error("unhandled transport answer");
        return { kind: "unreachable" };
      },
    };
    expect(failed(await run(port))).toContain("testSend never throws");
  });

  it.each(["//other.example/messages", "https://other.example/messages", "messages", "/m#frag", "/\\other.example/m"])(
    "refuses the path %s",
    async (path) => {
      const port: MessagingChannelPort = {
        ...messagingReferencePort,
        async testSend(ctx, input) {
          const result = await messagingReferencePort.testSend(ctx, input);
          await ctx.fetch(path);
          return result;
        },
      };
      expect(failed(await run(port))).toEqual(["requests name a path only"]);
    },
  );
});

describe("runMessagingConformance checks parse", () => {
  it("reports a parse that throws, without echoing the message", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      parse: () => {
        throw new Error("synthetic-secret-accessToken");
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual(["parse never throws"]);
    expect(detail(report, "parse never throws")).toBe(
      "threw for: own account, other account, malformed null, malformed text, malformed empty object, malformed field types",
    );
    expect(JSON.stringify(report)).not.toContain("synthetic-secret");
  });

  it("reports an async parse as not a summary, without an unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const listener = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", listener);
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      parse: (() => Promise.reject(new Error("synthetic"))) as never,
    };
    const report = await run(port);
    await new Promise((resolve) => setTimeout(resolve, 20));
    process.off("unhandledRejection", listener);
    expect(failed(report)).toEqual(["parse returns a summary"]);
    expect(unhandled).toEqual([]);
  });

  it("reports a parse that throws only on malformed input", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      parse(settings, body) {
        if (typeof body !== "object" || body === null) throw new Error("not an object");
        return messagingReferencePort.parse(settings, body);
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual(["parse never throws"]);
    expect(detail(report, "parse never throws")).toBe("threw for: malformed null, malformed text");
  });

  it("reports a parse that counts another account's events", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      parse(settings, body) {
        const account = (body as { account?: string } | null)?.account;
        return { ...messagingReferencePort.parse({ ...settings, accountId: account }, body), ignored: 0 };
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual(["parse counts only the own account"]);
    expect(detail(report, "parse counts only the own account")).toBe("unexpected counts for: other account");
  });

  it("reports a parse that does not count the own account's events and one that miscounts ignored", async () => {
    const none: MessagingChannelPort = {
      ...messagingReferencePort,
      parse: () => ({ messageIds: [], statusUpdates: 0, ignored: 0 }),
    };
    expect(failed(await run(none))).toEqual(["parse counts only the own account"]);
    const lost: MessagingChannelPort = {
      ...messagingReferencePort,
      parse: (settings, body) => ({ ...messagingReferencePort.parse(settings, body), ignored: 0 }),
    };
    const report = await run(lost);
    expect(detail(report, "parse counts only the own account")).toBe("unexpected counts for: other account");
  });

  it("reports a result that is not a summary", async () => {
    for (const result of [
      null,
      "text",
      { messageIds: "x", statusUpdates: 0, ignored: 0 },
      { messageIds: [], statusUpdates: -1, ignored: 0 },
      { messageIds: [], statusUpdates: 0, ignored: 0, extra: 1 },
      { messageIds: [1], statusUpdates: 0, ignored: 0 },
    ]) {
      const port: MessagingChannelPort = { ...messagingReferencePort, parse: () => result as never };
      const report = await run(port);
      expect(failed(report)).toEqual(["parse returns a summary"]);
    }
  });

  it("reports a parse result that carries the recipient or a credential value", async () => {
    const port: MessagingChannelPort = {
      ...messagingReferencePort,
      parse: (settings, body) => {
        const summary = messagingReferencePort.parse(settings, body);
        return { ...summary, messageIds: [...summary.messageIds, "synthetic-recipient"] };
      },
    };
    const report = await run(port);
    expect(failed(report)).toContain("results carry no credential value or recipient");
    expect(JSON.stringify(report)).not.toContain('synthetic-recipient"');
  });
});
