/**
 * Tenant roles and membership tuples. Shapes only: the
 * membership store, the policy matrix and the path strategies stay in the implementation, outside the SDK.
 */

/** Table roles. Ordered least to most privileged for readability only. */
export type TenantRole = "viewer" | "editor" | "owner";

export const TENANT_ROLES: readonly TenantRole[] = Object.freeze(["viewer", "editor", "owner"]);

/** A stored membership tuple: one principal, one tenant, one role. */
export interface Membership {
  readonly userId: string;
  readonly tenantId: string;
  readonly role: TenantRole;
  readonly createdAt: string;
}
