import type { CapabilityEntry, CapabilityId } from "./catalogue.js";
import type { ConnectorErrorCode } from "./errors.js";
import type { ConnectorContext } from "./fetch.js";

/**
 * Capability catalogue of the messaging-channel port. Append-only. Only operations a provider can serve are
 * listed; an id is added together with the port method that serves it. The message kind (text, template or
 * interactive) is a typed input field of `messaging.messages.create`, never a separate id.
 */
export const MESSAGING_CAPABILITIES = [
  { id: "messaging.messages.create", effect: "write" },
  { id: "messaging.media.get", effect: "read" },
] as const satisfies readonly CapabilityEntry[];

export type MessagingCapabilityId = (typeof MESSAGING_CAPABILITIES)[number]["id"];

/** A test send answers `sent` or one of the closed provider-answer codes. It never carries provider text. */
export type MessagingTestSendResult = { readonly kind: "sent" } | { readonly kind: ConnectorErrorCode };

/** What a parsed inbound body counts. Neutral: no event or field name of a provider. */
export interface MessagingInboundSummary {
  readonly messageIds: readonly string[];
  readonly statusUpdates: number;
  readonly ignored: number;
}

/**
 * The messaging-channel port an adapter implements. `testSend` never throws for a provider answer. `parse` is
 * pure (no fetch) and never throws; the host calls it only after its own signature check, and events that belong
 * to another account count as `ignored`. Send methods for real messages are added later, additively.
 */
export interface MessagingChannelPort<
  S extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
> {
  capabilities(): readonly CapabilityId[];
  testSend(context: ConnectorContext<S, C>, input: { readonly to: string }): Promise<MessagingTestSendResult>;
  parse(settings: S, body: unknown): MessagingInboundSummary;
}
