/**
 * The browser attestation port: how a page gets the token it sends with each API call. The token is only an input
 * that the server verifies; nothing here decides access.
 */
import { z } from "zod";

export const ATTESTATION_CONTRACT_VERSION = 1;

/** `read` for a request that changes nothing, `write` for a submit (a provider may issue a single-use token). */
export type AttestationKind = "read" | "write";

/** Why no token was issued: the provider could not be loaded or started, or it could not issue a token. */
export const ATTESTATION_FAILURE_REASONS = ["load_failed", "token_failed"] as const;
export type AttestationFailureReason = (typeof ATTESTATION_FAILURE_REASONS)[number];

export const AttestationResultSchema = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), token: z.string().min(1) }),
  z.strictObject({ ok: z.literal(false), reason: z.enum(ATTESTATION_FAILURE_REASONS) }),
]);
export type AttestationResult =
  { readonly ok: true; readonly token: string } | { readonly ok: false; readonly reason: AttestationFailureReason };

/** An attestation adapter. `token` resolves with a discriminated result and never rejects. */
export interface AttestationProvider {
  readonly id: string;
  readonly contractVersion: number;
  token(request: { readonly kind: AttestationKind }): Promise<AttestationResult>;
}

/**
 * The attestation configuration a rendered page carries, one strict variant per provider. Every value is public: the
 * configuration holds no secret and no debug token.
 */
export const AttestationConfigSchema = z.discriminatedUnion("provider", [
  z.strictObject({
    provider: z.literal("app-check"),
    siteKey: z.string().min(1),
    apiKey: z.string().min(1),
    projectId: z.string().min(1),
    appId: z.string().min(1),
  }),
]);
export type AttestationConfig = z.infer<typeof AttestationConfigSchema>;
