import type { ComponentContract } from "../component-contract.js";

// ---------------------------------------------------------------------------
// Deep-freeze helper for module-level contract declarations
// ---------------------------------------------------------------------------

/**
 * Deep-freeze a contract: freezes the object, its slots array,
 * declaredBehaviors array and any editable-field annotations. Returns the
 * same object (frozen in place).
 */
export function freeze(contract: ComponentContract): ComponentContract {
  Object.freeze(contract.slots);
  Object.freeze(contract.declaredBehaviors);
  if (contract.interactions) Object.freeze(contract.interactions);
  if (contract.motion) Object.freeze(contract.motion);
  if (contract.fields) {
    for (const annotation of Object.values(contract.fields)) Object.freeze(annotation);
    Object.freeze(contract.fields);
  }
  return Object.freeze(contract);
}
