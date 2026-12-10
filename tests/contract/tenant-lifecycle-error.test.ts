/**
 * Tests for TenantLifecycleError — typed lifecycle operation errors.
 */
import { describe, it, expect } from "vitest";
import { TenantLifecycleError } from "../../src/lifecycle/tenant-lifecycle-error.js";

describe("TenantLifecycleError", () => {
  it("constructs with operation, code, message, and tenantId", () => {
    const err = new TenantLifecycleError({
      operation: "create",
      code: "DUPLICATE_TENANT",
      message: 'Tenant "my-tenant" already exists',
      tenantId: "my-tenant",
    });

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(TenantLifecycleError);
    expect(err.name).toBe("TenantLifecycleError");
    expect(err.operation).toBe("create");
    expect(err.code).toBe("DUPLICATE_TENANT");
    expect(err.message).toBe('Tenant "my-tenant" already exists');
    expect(err.tenantId).toBe("my-tenant");
  });

  it("works without tenantId", () => {
    const err = new TenantLifecycleError({
      operation: "list",
      code: "INVALID_IDENTIFIER",
      message: "Invalid identifier format",
    });

    expect(err.tenantId).toBeUndefined();
    expect(err.operation).toBe("list");
    expect(err.code).toBe("INVALID_IDENTIFIER");
  });

  it("carries all defined operation types", () => {
    const operations = ["create", "read", "update", "delete", "list"] as const;

    for (const op of operations) {
      const err = new TenantLifecycleError({
        operation: op,
        code: "TENANT_NOT_FOUND",
        message: `Operation ${op} failed`,
      });
      expect(err.operation).toBe(op);
    }
  });

  it("carries all defined error codes", () => {
    const codes = [
      "INVALID_IDENTIFIER",
      "DUPLICATE_TENANT",
      "TENANT_NOT_FOUND",
      "VALIDATION_FAILED",
    ] as const;

    for (const code of codes) {
      const err = new TenantLifecycleError({
        operation: "create",
        code,
        message: `Error: ${code}`,
      });
      expect(err.code).toBe(code);
    }
  });

  it("has a proper stack trace", () => {
    const err = new TenantLifecycleError({
      operation: "delete",
      code: "TENANT_NOT_FOUND",
      message: "Not found",
      tenantId: "missing-tenant",
    });

    expect(err.stack).toBeDefined();
    expect(err.stack).toContain("TenantLifecycleError");
  });
});
