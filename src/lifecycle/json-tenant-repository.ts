/**
 * In-memory JSON-backed TenantRepository implementation.
 *
 * Provides CRUD + list operations on tenant configurations stored in a Map.
 * All inputs and outputs are deep-copied to prevent mutation.
 * Identifier validation uses the canonical TenantIdSchema.
 *
 * Architecture: strict identifiers, immutable deep-merge updates.
 * No mutation of caller-owned objects.
 * Actionable operational failures via TenantLifecycleError.
 */
import { TenantIdSchema } from "../schema/index.js";
import type { TenantConfiguration } from "../schema/index.js";
import type { TenantRepository, TenantMetadata } from "./tenant-repository.js";
import { TenantLifecycleError } from "./tenant-lifecycle-error.js";

/**
 * Deep-merge source into target.
 * - For plain objects: recursively merge.
 * - For arrays and primitives: source replaces target.
 * - Never mutates inputs; produces a new object.
 */
function deepMerge<T extends Record<string, unknown>>(
  target: T,
  source: Partial<T>,
): T {
  const result = structuredClone(target);

  for (const key of Object.keys(source) as Array<keyof T>) {
    const sourceVal = source[key];
    const targetVal = result[key];

    if (
      sourceVal !== null &&
      sourceVal !== undefined &&
      typeof sourceVal === "object" &&
      !Array.isArray(sourceVal) &&
      targetVal !== null &&
      targetVal !== undefined &&
      typeof targetVal === "object" &&
      !Array.isArray(targetVal)
    ) {
      // Recursive merge for plain objects
      (result as Record<string, unknown>)[key as string] = deepMerge(
        targetVal as Record<string, unknown>,
        sourceVal as Record<string, unknown>,
      );
    } else {
      // Arrays and primitives: replace
      (result as Record<string, unknown>)[key as string] = structuredClone(sourceVal);
    }
  }

  return result;
}

/**
 * Validate a tenant identifier against the canonical schema.
 * Returns true if valid, false otherwise.
 */
function isValidTenantId(id: string): boolean {
  return TenantIdSchema.safeParse(id).success;
}

/**
 * In-memory JSON-based TenantRepository.
 *
 * Stores configurations in insertion order (Map preserves insertion order).
 * All returned values are deep-copied.
 */
export class JsonTenantRepository implements TenantRepository {
  private readonly store: Map<string, TenantConfiguration>;

  /**
   * Create a new JsonTenantRepository.
   * @param initial - Optional array of configurations to seed the store.
   */
  constructor(initial?: readonly TenantConfiguration[]) {
    this.store = new Map();
    if (initial) {
      for (const config of initial) {
        // Apply same strict-identifier and duplicate checks as create
        if (!isValidTenantId(config.tenantId)) {
          throw new TenantLifecycleError({
            operation: "create",
            code: "INVALID_IDENTIFIER",
            message: `Invalid tenant identifier in initial data: "${config.tenantId}"`,
            tenantId: config.tenantId,
          });
        }
        if (this.store.has(config.tenantId)) {
          throw new TenantLifecycleError({
            operation: "create",
            code: "DUPLICATE_TENANT",
            message: `Duplicate tenant in initial data: "${config.tenantId}"`,
            tenantId: config.tenantId,
          });
        }
        this.store.set(config.tenantId, structuredClone(config));
      }
    }
  }

  create(config: TenantConfiguration): TenantConfiguration {
    const tenantId = config.tenantId;

    // Validate identifier first (fail before writing)
    if (!isValidTenantId(tenantId)) {
      throw new TenantLifecycleError({
        operation: "create",
        code: "INVALID_IDENTIFIER",
        message: `Invalid tenant identifier: "${tenantId}"`,
        tenantId,
      });
    }

    // Check for duplicate
    if (this.store.has(tenantId)) {
      throw new TenantLifecycleError({
        operation: "create",
        code: "DUPLICATE_TENANT",
        message: `Tenant "${tenantId}" already exists`,
        tenantId,
      });
    }

    // Store a deep copy (never store the caller's reference)
    const stored = structuredClone(config);
    this.store.set(tenantId, stored);

    // Return another deep copy (caller cannot mutate stored data)
    return structuredClone(stored);
  }

  read(tenantId: string): TenantConfiguration | null {
    // Validate identifier — strict identifiers on all operations
    if (!isValidTenantId(tenantId)) {
      throw new TenantLifecycleError({
        operation: "read",
        code: "INVALID_IDENTIFIER",
        message: `Invalid tenant identifier: "${tenantId}"`,
        tenantId,
      });
    }

    const stored = this.store.get(tenantId);
    if (stored === undefined) {
      return null;
    }
    return structuredClone(stored);
  }

  list(): TenantMetadata[] {
    const result: TenantMetadata[] = [];
    for (const config of this.store.values()) {
      result.push({
        tenantId: config.tenantId,
        name: config.name,
        version: config.metadata.version,
        createdAt: config.metadata.createdAt,
        updatedAt: config.metadata.updatedAt,
      });
    }
    return result;
  }

  update(tenantId: string, partial: Partial<TenantConfiguration>): TenantConfiguration {
    // Validate identifier first — strict identifiers on all operations
    if (!isValidTenantId(tenantId)) {
      throw new TenantLifecycleError({
        operation: "update",
        code: "INVALID_IDENTIFIER",
        message: `Invalid tenant identifier: "${tenantId}"`,
        tenantId,
      });
    }

    // Check existence
    if (!this.store.has(tenantId)) {
      throw new TenantLifecycleError({
        operation: "update",
        code: "TENANT_NOT_FOUND",
        message: `Tenant "${tenantId}" not found`,
        tenantId,
      });
    }

    // Reject tenantId changes — identifiers are immutable
    if (partial.tenantId !== undefined && partial.tenantId !== tenantId) {
      throw new TenantLifecycleError({
        operation: "update",
        code: "INVALID_IDENTIFIER",
        message: `Cannot change tenant identifier via update (from "${tenantId}" to "${partial.tenantId}")`,
        tenantId,
      });
    }

    // If partial includes a tenantId (same as existing), validate its format
    if (partial.tenantId !== undefined && !isValidTenantId(partial.tenantId)) {
      throw new TenantLifecycleError({
        operation: "update",
        code: "INVALID_IDENTIFIER",
        message: `Invalid tenant identifier in update: "${partial.tenantId}"`,
        tenantId: partial.tenantId,
      });
    }

    // Deep-merge the partial into the existing stored config
    const existing = this.store.get(tenantId)!;
    const merged = deepMerge(
      existing as unknown as Record<string, unknown>,
      partial as unknown as Record<string, unknown>,
    ) as unknown as TenantConfiguration;

    // Store the merged result
    this.store.set(tenantId, merged);

    // Return a deep copy
    return structuredClone(merged);
  }

  delete(tenantId: string): void {
    // Validate identifier first — strict identifiers on all operations
    if (!isValidTenantId(tenantId)) {
      throw new TenantLifecycleError({
        operation: "delete",
        code: "INVALID_IDENTIFIER",
        message: `Invalid tenant identifier: "${tenantId}"`,
        tenantId,
      });
    }

    if (!this.store.has(tenantId)) {
      throw new TenantLifecycleError({
        operation: "delete",
        code: "TENANT_NOT_FOUND",
        message: `Tenant "${tenantId}" not found`,
        tenantId,
      });
    }
    this.store.delete(tenantId);
  }
}
