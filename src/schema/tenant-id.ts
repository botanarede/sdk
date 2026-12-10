/**
 * Strict tenant identifier schema.
 *
 * Tenant identifiers follow a strict lowercase grammar:
 * - Must start with a lowercase ASCII letter
 * - May contain lowercase letters, digits, and hyphens
 * - Must not start or end with a hyphen
 * - Must not contain consecutive hyphens
 * - Length between 3 and 63 characters (DNS-safe)
 */
import { z } from "zod";

/**
 * Regex for a strict tenant identifier:
 * - Starts with [a-z]
 * - Body is [a-z0-9] segments separated by single hyphens
 * - Ends with [a-z0-9] (no trailing hyphen)
 * - No consecutive hyphens
 * - Minimum matching is 1 char (length enforced by .min())
 */
const TENANT_ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9][a-z0-9]*)*$/;

const MIN_LENGTH = 3;
const MAX_LENGTH = 63;

export const TenantIdSchema = z
  .string()
  .min(MIN_LENGTH, `Tenant identifier must be at least ${MIN_LENGTH} characters`)
  .max(MAX_LENGTH, `Tenant identifier must be at most ${MAX_LENGTH} characters`)
  .regex(
    TENANT_ID_PATTERN,
    "Tenant identifier must be lowercase, start with a letter, end with a letter or digit, contain only letters, digits, and non-consecutive hyphens",
  );

export type TenantId = z.infer<typeof TenantIdSchema>;
