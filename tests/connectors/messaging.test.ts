import { describe, expect, it } from "vitest";
import {
  CAPABILITY_ID_PATTERN,
  CapabilityCatalogueSchema,
  CONNECTOR_CONTRACT_VERSION,
  CONNECTOR_ERROR_CODES,
  MESSAGING_CAPABILITIES,
  STUDIO_CAPABILITIES,
  defineConnectorManifest,
} from "../../src/connectors/index.js";
import type {
  CapabilityId,
  ConnectorContext,
  ConnectorErrorCode,
  MessagingCapabilityId,
  MessagingChannelPort,
  MessagingInboundSummary,
  MessagingTestSendResult,
} from "../../src/connectors/index.js";

describe("messaging capability catalogue", () => {
  it("is a valid catalogue: unique ids that match the naming pattern, each with an effect", () => {
    expect(CapabilityCatalogueSchema.safeParse(MESSAGING_CAPABILITIES).success).toBe(true);
    for (const entry of MESSAGING_CAPABILITIES) expect(entry.id).toMatch(CAPABILITY_ID_PATTERN);
  });

  it("lists exactly the two inventoried ids with their effects", () => {
    expect(MESSAGING_CAPABILITIES.map((entry) => [entry.id, entry.effect])).toEqual([
      ["messaging.messages.create", "write"],
      ["messaging.media.get", "read"],
    ]);
  });

  it("has no id for the message kind, the reply-window policy, verification or the handshake", () => {
    const ids: string[] = MESSAGING_CAPABILITIES.map((entry) => entry.id);
    expect(ids.filter((id) => /text|template|interactive|window|verify|handshake/i.test(id))).toEqual([]);
  });

  it("shares no id with the studio catalogue and stays in its own domain", () => {
    const studio = new Set<string>(STUDIO_CAPABILITIES.map((entry) => entry.id));
    for (const entry of MESSAGING_CAPABILITIES) {
      expect(studio.has(entry.id)).toBe(false);
      expect(entry.id.startsWith("messaging.")).toBe(true);
    }
  });

  it("refuses a duplicate id", () => {
    const result = CapabilityCatalogueSchema.safeParse([...MESSAGING_CAPABILITIES, MESSAGING_CAPABILITIES[0]]);
    expect(result.success).toBe(false);
  });
});

describe("messaging channel port types", () => {
  const manifest = defineConnectorManifest({
    adapterId: "reference-messaging",
    version: "1.0.0",
    contract: CONNECTOR_CONTRACT_VERSION,
    port: "messaging",
    capabilities: MESSAGING_CAPABILITIES.map((entry) => entry.id),
    settings: [{ key: "endpoint", label: "Endpoint", type: "endpoint", required: true }],
    credentials: [{ key: "token", label: "Token", type: "secret", required: true }],
  });

  const port: MessagingChannelPort = {
    capabilities: (): readonly CapabilityId[] => MESSAGING_CAPABILITIES.map((entry) => entry.id),
    async testSend(context: ConnectorContext, input: { readonly to: string }): Promise<MessagingTestSendResult> {
      const answer = await context.fetch("/messages", { method: "POST", body: JSON.stringify({ to: input.to }) });
      return answer.kind === "ok" && answer.status === 200 ? { kind: "sent" } : { kind: "provider_error" };
    },
    parse(_settings: Record<string, unknown>, body: unknown): MessagingInboundSummary {
      return { messageIds: Array.isArray(body) ? body.map(String) : [], statusUpdates: 0, ignored: 0 };
    },
  };

  it("lets a port implement the three methods and a manifest declare the catalogue ids", async () => {
    expect(manifest.port).toBe("messaging");
    expect(port.capabilities()).toEqual(manifest.capabilities);
    const result = await port.testSend(
      {
        settings: {},
        credentials: {},
        fetch: async () => ({ kind: "ok", status: 200, body: {} }),
      },
      { to: "synthetic-contact" },
    );
    expect(result).toEqual({ kind: "sent" });
    expect(port.parse({}, ["a", "b"])).toEqual({ messageIds: ["a", "b"], statusUpdates: 0, ignored: 0 });
  });

  it("types the test result as sent or a closed error code, and the capability id as the catalogue ids", () => {
    const sent: MessagingTestSendResult = { kind: "sent" };
    const rejected: MessagingTestSendResult = { kind: "rejected" };
    const codes: ConnectorErrorCode[] = [...CONNECTOR_ERROR_CODES];
    const id: MessagingCapabilityId = "messaging.media.get";
    // @ts-expect-error a result kind outside `sent` and the error codes is refused
    const unknownKind: MessagingTestSendResult = { kind: "queued" };
    // @ts-expect-error an id outside the catalogue is refused
    const unknownId: MessagingCapabilityId = "messaging.messages.delete";
    expect([sent.kind, rejected.kind, id, codes.length > 0, unknownKind, unknownId]).toBeDefined();
  });
});
