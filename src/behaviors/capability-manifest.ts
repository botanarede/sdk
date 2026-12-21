/**
 * Capability manifest helpers — one read shape for what a component declares:
 * the behaviours it may dispatch, the client interactions it holds state for and
 * the motion it performs. Absent `interactions`/`motion` fields read as `[]`, so
 * contracts written before the manifest existed stay valid.
 */
import type { BehaviorType, ComponentContract, InteractionType, MotionType } from "../registry/component-contract.js";

/** What one component declares it can do. */
export interface CapabilityManifest {
  readonly declaredBehaviors: readonly BehaviorType[];
  readonly interactions: readonly InteractionType[];
  readonly motion: readonly MotionType[];
}

/** The capability manifest of one contract, with absent fields read as empty. */
export function getCapabilityManifest(
  contract: Pick<ComponentContract, "declaredBehaviors" | "interactions" | "motion">,
): CapabilityManifest {
  return {
    declaredBehaviors: contract.declaredBehaviors,
    interactions: contract.interactions ?? [],
    motion: contract.motion ?? [],
  };
}

/** Every interaction declared across the given contracts, by component then interaction. */
export function declaredInteractions(
  contracts: Readonly<Record<string, Pick<ComponentContract, "declaredBehaviors" | "interactions" | "motion">>>,
): readonly { readonly component: string; readonly interaction: InteractionType }[] {
  const declared: { component: string; interaction: InteractionType }[] = [];
  for (const component of Object.keys(contracts).sort()) {
    const contract = contracts[component];
    if (!contract) continue;
    for (const interaction of getCapabilityManifest(contract).interactions) declared.push({ component, interaction });
  }
  return declared;
}
