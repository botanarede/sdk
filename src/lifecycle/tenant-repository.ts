/**
 * TenantRepository port interface — provider-independent lifecycle contract.
 *
 * Defines CRUD + list operations for tenant configuration persistence.
 * Implementations may be JSON file-based, in-memory, or database-backed.
 *
 * Architecture: strict identifiers, immutable deep-merge updates.
 * No mutation of caller-owned objects.
 */
import type { TenantConfiguration } from "../schema/index.js";

/**
 * Metadata summary for a stored tenant configuration (returned by list).
 */
export interface TenantMetadata {
  readonly tenantId: string;
  readonly name: string;
  readonly version: string;
  readonly updatedAt?: string;
  readonly createdAt: string;
}

/**
 * Port interface for tenant configuration lifecycle operations.
 *
 * All operations that return TenantConfiguration return a deep copy.
 * Operations that accept TenantConfiguration never mutate the caller's object.
 */
export interface TenantRepository {
  /**
   * Create a new tenant configuration.
   * @throws TenantLifecycleError with INVALID_IDENTIFIER if tenantId is invalid.
   * @throws TenantLifecycleError with DUPLICATE_TENANT if tenantId already exists.
   */
  create(config: TenantConfiguration): TenantConfiguration;

  /**
   * Read a tenant configuration by its identifier.
   * @returns The configuration or null if not found.
   */
  read(tenantId: string): TenantConfiguration | null;

  /**
   * List metadata for all stored tenant configurations.
   * @returns Array of TenantMetadata in stable order.
   */
  list(): TenantMetadata[];

  /**
   * Update an existing tenant configuration with deep-merge semantics.
   * The partial update is deep-merged into the existing configuration.
   * @throws TenantLifecycleError with TENANT_NOT_FOUND if tenantId does not exist.
   * @throws TenantLifecycleError with INVALID_IDENTIFIER if tenantId in update is invalid.
   */
  update(tenantId: string, partial: Partial<TenantConfiguration>): TenantConfiguration;

  /**
   * Delete a tenant configuration.
   * @throws TenantLifecycleError with TENANT_NOT_FOUND if tenantId does not exist.
   */
  delete(tenantId: string): void;
}
