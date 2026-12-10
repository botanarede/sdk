/**
 * Resolution module barrel — page resolution types and operations.
 */
export type {
  ResolutionPlan,
  ResolvedSlot,
  ResolvedInstance,
  ResolutionDiagnostic,
  ResolutionDiagnosticCode,
  ResolutionOptions,
} from "./resolution-plan.js";

export { resolve } from "./resolve.js";
export { resolveToken } from "./resolve-token.js";
export type { TokenResult } from "./resolve-token.js";
