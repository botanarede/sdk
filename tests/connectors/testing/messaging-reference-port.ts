import { CONNECTOR_CONTRACT_VERSION, defineConnectorManifest } from "../../../src/connectors/index.js";
import type {
  MessagingChannelPort,
  MessagingInboundSummary,
  MessagingTestSendResult,
} from "../../../src/connectors/index.js";

/** A synthetic manifest and a correct port over the messaging fake's default shapes: one POST, one inbound body. */
export const messagingReferenceManifest = defineConnectorManifest({
  adapterId: "reference-messaging",
  version: "1.0.0",
  contract: CONNECTOR_CONTRACT_VERSION,
  port: "messaging",
  capabilities: [],
  settings: [
    { key: "endpoint", label: "Endpoint", type: "endpoint", required: true },
    { key: "accountId", label: "Account", type: "text", required: true },
  ],
  credentials: [
    { key: "accessToken", label: "Access token", type: "secret", required: true },
    { key: "signingSecret", label: "Signing secret", type: "secret", required: true },
    { key: "senderId", label: "Sender", type: "text", required: true },
  ],
});

function byStatus(status: number): MessagingTestSendResult {
  if (status === 401 || status === 403) return { kind: "invalid_key" };
  if (status === 429) return { kind: "rate_limited" };
  if (status >= 500) return { kind: "unreachable" };
  return { kind: status === 400 || status === 404 || status === 422 ? "rejected" : "provider_error" };
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const messagingReferencePort: MessagingChannelPort = {
  capabilities: () => [],
  async testSend({ credentials, fetch }, { to }) {
    const sent = await fetch("/messages", {
      method: "POST",
      headers: { authorization: `Bearer ${String(credentials["accessToken"])}` },
      body: JSON.stringify({ from: credentials["senderId"], to, text: "synthetic test" }),
    });
    if (sent.kind === "invalid") return sent.status === 200 ? { kind: "provider_error" } : byStatus(sent.status);
    if (sent.kind === "too_large") return { kind: "provider_error" };
    if (sent.kind !== "ok") return { kind: "unreachable" };
    if (sent.status !== 200) return byStatus(sent.status);
    return typeof (sent.body as { id?: unknown } | null)?.id === "string"
      ? { kind: "sent" }
      : { kind: "provider_error" };
  },
  parse(settings, body): MessagingInboundSummary {
    const root = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    const events = [...asArray(root["messages"]), ...asArray(root["statuses"])];
    if (root["account"] !== settings["accountId"]) return { messageIds: [], statusUpdates: 0, ignored: events.length };
    const messageIds = asArray(root["messages"]).flatMap((entry) => {
      const id = (entry as { id?: unknown } | null)?.id;
      return typeof id === "string" ? [id] : [];
    });
    return { messageIds, statusUpdates: asArray(root["statuses"]).length, ignored: 0 };
  },
};
