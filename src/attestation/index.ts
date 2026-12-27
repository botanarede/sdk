/**
 * `@botanarede/sdk/attestation`: the framework-free attestation port, its schemas and the development adapter.
 * Provider adapters have their own subpath (`./app-check`), so this entry loads no provider SDK.
 */
export {
  ATTESTATION_CONTRACT_VERSION,
  ATTESTATION_FAILURE_REASONS,
  AttestationConfigSchema,
  AttestationResultSchema,
} from "./port.js";
export type {
  AttestationConfig,
  AttestationFailureReason,
  AttestationKind,
  AttestationProvider,
  AttestationResult,
} from "./port.js";
export { devAttestation } from "./dev.js";
