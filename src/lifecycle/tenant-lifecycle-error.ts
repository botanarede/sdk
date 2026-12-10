/**
 * Typed error for tenant configuration lifecycle operations.
 *
 * Thrown/returned when a lifecycle operation (create, update, delete) is rejected.
 * Carries the operation context for actionable failure reporting.
 *
 * Architecture: strict identifiers and lifecycle rejections.
 */

/**
 * Lifecycle operation types.
 */
export type LifecycleOperation = "create" | "read" | "update" | "delete" | "list";

/**
 * Lifecycle error codes for machine-readable triage.
 */
export type LifecycleErrorCode =
  | "INVALID_IDENTIFIER"
  | "DUPLICATE_TENANT"
  | "TENANT_NOT_FOUND"
  | "VALIDATION_FAILED";

/**
 * Typed error for tenant lifecycle operation failures.
 *
 * Identifies the rejected operation and the reason.
 * Never thrown for validation — only for lifecycle operation rejections.
 */
export class TenantLifecycleError extends Error {
  public readonly operation: LifecycleOperation;
  public readonly code: LifecycleErrorCode;
  public readonly tenantId?: string;

  constructor(options: {
    operation: LifecycleOperation;
    code: LifecycleErrorCode;
    message: string;
    tenantId?: string;
  }) {
    super(options.message);
    this.name = "TenantLifecycleError";
    this.operation = options.operation;
    this.code = options.code;
    this.tenantId = options.tenantId;
  }
}
