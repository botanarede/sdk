import { describe, expect, it } from "vitest";
import { CONNECTOR_ERROR_CODES } from "../../../src/connectors/index.js";
import { MESSAGING_FAKE_SCENARIOS, createMessagingFake } from "../../../src/connectors/testing/index.js";
import { messagingReferenceManifest, messagingReferencePort } from "./messaging-reference-port.js";

describe("createMessagingFake", () => {
  it("scripts every code a send can answer, rejected included, and no credential-format code", () => {
    expect([...MESSAGING_FAKE_SCENARIOS]).toEqual([
      "sent",
      "invalid_key",
      "rate_limited",
      "unreachable",
      "provider_error",
      "rejected",
    ]);
    expect(MESSAGING_FAKE_SCENARIOS.filter((name) => name !== "sent")).toEqual(
      CONNECTOR_ERROR_CODES.filter(
        (code) => code !== "invalid_key_format" && code !== "timeout" && code !== "invalid_output",
      ),
    );
  });

  it("counts the variants of a scenario and covers errors with a JSON body and every transport failure", async () => {
    const fake = createMessagingFake();
    expect(MESSAGING_FAKE_SCENARIOS.map((scenario) => fake.variants(scenario))).toEqual([1, 2, 2, 5, 1, 2]);
    const seen = new Set<string>();
    for (let variant = 0; variant < fake.variants("unreachable"); variant += 1) {
      fake.script("unreachable", variant);
      seen.add(JSON.stringify(await fake.fetch("/messages")));
    }
    expect(seen.size).toBe(5);
  });

  it("answers the scripted variant, repeats the last answer and records each call, then clears them on script", async () => {
    const fake = createMessagingFake({
      answers: { sent: [[{ kind: "network" }, { kind: "ok", status: 200, body: { id: "x" } }]] },
    });
    fake.script("sent");
    expect(await fake.fetch("/a", { method: "POST", body: "{}" })).toEqual({ kind: "network" });
    expect(await fake.fetch("/b")).toMatchObject({ kind: "ok" });
    expect(await fake.fetch("/c")).toMatchObject({ kind: "ok" });
    expect(fake.calls).toEqual([{ path: "/a", init: { method: "POST", body: "{}" } }, { path: "/b" }, { path: "/c" }]);
    fake.script("rejected");
    expect(fake.calls).toEqual([]);
    fake.script("rejected", 99);
    expect(await fake.fetch("/d")).toEqual({ kind: "network" });
  });

  it("builds a synthetic context, fills the account setting and tracks credential values as sensitive", () => {
    const fake = createMessagingFake({ sensitive: ["extra"] });
    const context = fake.context(messagingReferenceManifest);
    expect(context.settings).toEqual({
      endpoint: "synthetic-endpoint",
      accountId: "synthetic-account",
    });
    expect(context.credentials).toEqual({
      accessToken: "synthetic-secret-accessToken",
      signingSecret: "synthetic-secret-signingSecret",
      senderId: "synthetic-senderId",
    });
    expect(fake.sensitive).toEqual([
      "extra",
      "synthetic-secret-accessToken",
      "synthetic-secret-signingSecret",
      "synthetic-senderId",
    ]);
    expect(fake.recipient).toBe("synthetic-recipient");
    expect(fake.context().settings).toEqual({ accountId: "synthetic-account" });
  });

  it("uses a configured account setting and account", () => {
    const fake = createMessagingFake({ accountSetting: "channelId", account: "synthetic-channel" });
    expect(fake.context().settings).toEqual({ channelId: "synthetic-channel" });
    expect(JSON.stringify(fake.inbound[0]?.body)).toContain("synthetic-channel");
  });

  it("offers inbound bodies for the own account, another account and malformed input, each parsed as expected", () => {
    const fake = createMessagingFake();
    expect(fake.inbound.map((entry) => entry.name)).toEqual([
      "own account",
      "other account",
      "malformed null",
      "malformed text",
      "malformed empty object",
      "malformed field types",
    ]);
    const { settings } = fake.context(messagingReferenceManifest);
    for (const entry of fake.inbound) {
      const summary = messagingReferencePort.parse(settings, entry.body);
      expect(summary.messageIds).toEqual(entry.expected.messageIds);
      expect(summary.statusUpdates).toBe(entry.expected.statusUpdates);
      if (entry.expected.ignored !== undefined) expect(summary.ignored).toBe(entry.expected.ignored);
    }
  });

  it("takes its own inbound cases", () => {
    const inbound = [{ name: "own", body: {}, expected: { messageIds: [], statusUpdates: 0 } }];
    expect(createMessagingFake({ inbound }).inbound).toBe(inbound);
  });
});
