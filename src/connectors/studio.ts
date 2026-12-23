import type { CapabilityEntry, CapabilityId } from "./catalogue.js";
import type { ConnectorErrorCode } from "./errors.js";
import type { ConnectorContext } from "./fetch.js";

/**
 * Capability catalogue of the studio-management port. Append-only. Only operations a provider can serve are
 * listed; an id is added together with the port method that serves it.
 */
export const STUDIO_CAPABILITIES = [
  { id: "studio.sessions.list", effect: "read" },
  { id: "studio.plans.list", effect: "read" },
  { id: "studio.members.search", effect: "read" },
  { id: "studio.contracts.list", effect: "read" },
  { id: "studio.leads.create", effect: "write" },
  { id: "studio.trialBookings.create", effect: "write" },
] as const satisfies readonly CapabilityEntry[];

export type StudioCapabilityId = (typeof STUDIO_CAPABILITIES)[number]["id"];

/** A test read answers a count, or one of the closed provider-answer codes. It never carries provider text. */
export type StudioTestReadResult =
  { readonly kind: "ok"; readonly count: number } | { readonly kind: ConnectorErrorCode };

/**
 * The studio-management port an adapter implements. `testRead` never throws for a provider answer.
 * Capability-specific methods are added later, additively.
 */
export interface StudioSystemPort<
  S extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
> {
  capabilities(): readonly CapabilityId[];
  testRead(context: ConnectorContext<S, C>): Promise<StudioTestReadResult>;
}
