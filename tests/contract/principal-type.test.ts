/**
 * Tests for the Principal discriminated union.
 */
import { describe, it, expect } from "vitest";
import { principalId, type Principal } from "../../src/contracts/principal-type.js";

describe("Principal — human and agent", () => {
  it("accepts a conforming human principal", () => {
    const human: Principal = {
      kind: "human",
      uid: "user-synthetic-1",
      verifiedIdentifiers: ["email:synthetic@example.test"],
      mfa: true,
      authTime: "2026-01-01T00:00:00.000Z",
    };
    expect(principalId(human)).toBe("user-synthetic-1");
  });

  it("accepts a conforming agent principal", () => {
    const agent: Principal = {
      kind: "agent",
      id: "agent-synthetic-1",
      tokenBoundToTenant: "tenant-a",
      oauthScopes: ["tenant:read"],
    };
    expect(principalId(agent)).toBe("agent-synthetic-1");
  });

  it("narrows by kind", () => {
    const principals: Principal[] = [
      { kind: "human", uid: "u1", verifiedIdentifiers: [], mfa: false, authTime: "2026-01-01T00:00:00.000Z" },
      { kind: "agent", id: "a1", tokenBoundToTenant: "tenant-a", oauthScopes: [] },
    ];
    const ids = principals.map(principalId);
    expect(ids).toEqual(["u1", "a1"]);
  });
});
