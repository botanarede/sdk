import { describe, expect, it } from "vitest";
import { CONNECTOR_ERROR_CODES, ConnectorErrorCodeSchema } from "../../src/connectors/index.js";

describe("connector error codes", () => {
  it("is the closed provider-answer union, in snake_case", () => {
    expect([...CONNECTOR_ERROR_CODES]).toEqual([
      "invalid_key",
      "invalid_key_format",
      "rate_limited",
      "unreachable",
      "provider_error",
      "rejected",
    ]);
    for (const code of CONNECTOR_ERROR_CODES) expect(code).toMatch(/^[a-z]+(_[a-z]+)*$/);
  });

  it("appends rejected after the existing codes and accepts it", () => {
    expect(CONNECTOR_ERROR_CODES.indexOf("rejected")).toBe(CONNECTOR_ERROR_CODES.length - 1);
    expect(ConnectorErrorCodeSchema.safeParse("rejected").success).toBe(true);
  });

  it("does not carry a permission code yet", () => {
    expect(ConnectorErrorCodeSchema.safeParse("permission_denied").success).toBe(false);
    expect(ConnectorErrorCodeSchema.safeParse("rate_limited").success).toBe(true);
  });
});
