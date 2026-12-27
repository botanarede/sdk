import type { ComponentContract, ComponentRegistry, ContractMap } from "../registry/index.js";
import type { RegistryDesignManifest } from "../registry/design-manifest.js";
import type { DesignPatch, DesignProblem } from "./patch.js";

export { DESIGN_SOURCE_CONTRACT_VERSION } from "./patch.js";
export type { DesignProblem } from "./patch.js";

/** A page/section target the translated source node belongs to. */
export interface DesignSourceTarget {
  readonly pageId: string;
  readonly sectionId: string;
  /** Optional component key used to match a target to a source node type. */
  readonly component?: string;
}

/**
 * Host-provided dependencies for one translation. The manifest is data produced by `describeRegistry()`;
 * contracts can be supplied when the host has the matching Zod registry. Nothing is read from the environment.
 *
 * `target` addresses one source node; `targets` matches several nodes by component or index.
 */
export interface DesignSourceContext {
  readonly manifest?: RegistryDesignManifest;
  readonly manifestVersion?: string;
  readonly registry?: ComponentRegistry | ContractMap;
  readonly contracts?: ContractMap;
  readonly target?: DesignSourceTarget;
  readonly targets?: readonly DesignSourceTarget[];
}

/** One item the translator could not carry without loss. `code` is the stable reason. */
export type DesignFidelityItem = DesignProblem;

/**
 * Counts and per-item reasons for the part of a source tree a patch carries.
 *
 * The structured-tree adapter is all-or-nothing: a successful report has empty `lossy` and `refused`
 * arrays, and any refusal returns no patch.
 */
export interface DesignFidelityReport {
  readonly manifestVersion: string;
  readonly mapped: number;
  readonly lossy: readonly DesignFidelityItem[];
  readonly refused: readonly DesignFidelityItem[];
}

export type DesignSourceResult =
  | { readonly patch: DesignPatch; readonly report: DesignFidelityReport }
  | { readonly refused: true; readonly problems: readonly DesignProblem[] };

/**
 * Pure, framework-free inbound port. Implementations must return a structured refusal rather than throw
 * for any provider/tool response. The structured-tree adapter is all-or-nothing: success has empty
 * `lossy` and `refused` fidelity arrays; any refusal returns no patch.
 */
export interface DesignSourceAdapter {
  readonly id: string;
  readonly contractVersion: number;
  translate(input: unknown, context: DesignSourceContext): DesignSourceResult;
}

export type DesignContractMap = Readonly<Record<string, ComponentContract>>;

/** Neutral adapter id: a lower-case word with no provider, product or tenant name. */
export const DESIGN_ADAPTER_ID_PATTERN = /^[a-z][a-z0-9-]{1,63}$/;
