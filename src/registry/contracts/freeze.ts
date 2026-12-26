import type { ComponentContract } from "../component-contract.js";

// ---------------------------------------------------------------------------
// Deep-freeze helper for module-level contract declarations
// ---------------------------------------------------------------------------

/**
 * Deep-freeze a contract: freezes the object, its slots array, and
 * declaredBehaviors array. Returns the same object (frozen in place).
 */
export function freeze(contract: ComponentContract): ComponentContract {
  Object.freeze(contract.slots);
  Object.freeze(contract.declaredBehaviors);
  if (contract.interactions) Object.freeze(contract.interactions);
  if (contract.motion) Object.freeze(contract.motion);
  return Object.freeze(contract);
}
