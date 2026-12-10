/**
 * Principal — discriminated union of human and agent identities.
 *
 * The Auth port verifies a signed token and produces one of these; policy
 * decisions treat humans and agents as the same kind of principal. Agents
 * carry an explicit tenant binding and OAuth scopes.
 */

/** A human principal, verified through the Auth port. */
export interface HumanPrincipal {
  readonly kind: "human";
  readonly uid: string;
  readonly verifiedIdentifiers: readonly string[];
  readonly mfa: boolean;
  readonly authTime: string;
  /**
   * The platform claim carried by the verified token. It is necessary but
   * never sufficient for platform access: the API applies its own further
   * checks before granting it.
   */
  readonly platform?: boolean;
}

/**
 * An agent principal (MCP / WebMCP client), verified through the Auth port.
 * Always bound to exactly one tenant — an agent token is never tenant-wide.
 */
export interface AgentPrincipal {
  readonly kind: "agent";
  readonly id: string;
  readonly tokenBoundToTenant: string;
  readonly oauthScopes: readonly string[];
}

/** Discriminated union: every principal is either a human or an agent. */
export type Principal = HumanPrincipal | AgentPrincipal;

/** Narrow a principal to its stable identifier, regardless of kind. */
export function principalId(principal: Principal): string {
  return principal.kind === "human" ? principal.uid : principal.id;
}
