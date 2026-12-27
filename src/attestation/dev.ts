/**
 * The development adapter: a fixed value for a local page or an emulator whose verifier accepts anything. A
 * production server refuses it.
 */
import { ATTESTATION_CONTRACT_VERSION, type AttestationProvider } from "./port.js";

export const devAttestation: AttestationProvider = Object.freeze({
  id: "dev",
  contractVersion: ATTESTATION_CONTRACT_VERSION,
  token: async () => ({ ok: true as const, token: "local-browser" }),
});
