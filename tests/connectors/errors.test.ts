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
      "timeout",
      "invalid_output",
    ]);
    for (const code of CONNECTOR_ERROR_CODES) expect(code).toMatch(/^[a-z]+(_[a-z]+)*$/);
  });

  it("keeps the earlier codes in place and appends timeout and invalid_output last", () => {
    expect(CONNECTOR_ERROR_CODES.slice(0, 6)).toEqual([
      "invalid_key",
      "invalid_key_format",
      "rate_limited",
      "unreachable",
      "provider_error",
      "rejected",
    ]);
    expect(CONNECTOR_ERROR_CODES.indexOf("timeout")).toBe(CONNECTOR_ERROR_CODES.length - 2);
    expect(CONNECTOR_ERROR_CODES.indexOf("invalid_output")).toBe(CONNECTOR_ERROR_CODES.length - 1);
    for (const code of ["rejected", "timeout", "invalid_output"]) {
      expect(ConnectorErrorCodeSchema.safeParse(code).success).toBe(true);
    }
  });

  it("does not carry a permission code yet", () => {
    expect(ConnectorErrorCodeSchema.safeParse("permission_denied").success).toBe(false);
    expect(ConnectorErrorCodeSchema.safeParse("rate_limited").success).toBe(true);
  });
});
