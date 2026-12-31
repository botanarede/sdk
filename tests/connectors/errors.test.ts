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
      "permission_denied",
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
    expect(CONNECTOR_ERROR_CODES.slice(6, 8)).toEqual(["timeout", "invalid_output"]);
    for (const code of ["rejected", "timeout", "invalid_output"]) {
      expect(ConnectorErrorCodeSchema.safeParse(code).success).toBe(true);
    }
  });

  it("appends permission_denied last", () => {
    expect(CONNECTOR_ERROR_CODES.at(-1)).toBe("permission_denied");
    expect(ConnectorErrorCodeSchema.safeParse("permission_denied").success).toBe(true);
    expect(ConnectorErrorCodeSchema.safeParse("rate_limited").success).toBe(true);
  });
});
