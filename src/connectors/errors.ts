import { z } from "zod";

/**
 * Closed, append-only set of provider-answer codes a connector port returns (as `kind`) instead of throwing.
 * A new code is an addition; an existing code never changes meaning.
 */
export const CONNECTOR_ERROR_CODES = [
  "invalid_key",
  "invalid_key_format",
  "rate_limited",
  "unreachable",
  "provider_error",
  "rejected",
  "timeout",
  "invalid_output",
  "permission_denied",
] as const;

export type ConnectorErrorCode = (typeof CONNECTOR_ERROR_CODES)[number];

export const ConnectorErrorCodeSchema = z.enum(CONNECTOR_ERROR_CODES);

/** Codes `parseConnectorConfig` reports per field. They describe the input shape, never a provider answer. */
export const CONNECTOR_CONFIG_ERROR_CODES = ["required", "invalid_type", "invalid_value"] as const;

export type ConnectorConfigErrorCode = (typeof CONNECTOR_CONFIG_ERROR_CODES)[number];
