/**
 * Design entry point — @botanarede/sdk/design
 *
 * Inbound design-source contracts: a strict DesignPatch, the never-throwing DesignSourceAdapter
 * port and the neutral structured-tree adapter. Framework-free; imports only `zod`, the schema
 * and the registry. No I/O, no network, no environment read.
 */
export {
  DESIGN_ADAPTER_ID_PATTERN,
  DESIGN_SOURCE_CONTRACT_VERSION,
  type DesignContractMap,
  type DesignFidelityItem,
  type DesignFidelityReport,
  type DesignSourceAdapter,
  type DesignSourceContext,
  type DesignSourceResult,
  type DesignSourceTarget,
} from "./source-adapter.js";
export {
  DESIGN_PATCH_EXAMPLE,
  DESIGN_PATCH_OPERATION_NAMES,
  DESIGN_PROBLEM_CODES,
  DESIGN_TOKEN_NAMES,
  DesignPatchOperationSchema,
  DesignPatchSchema,
  DesignTokenNameSchema,
  DesignTokenValueSchema,
  SectionSetPropsOperationSchema,
  ThemeSetTokenOperationSchema,
  type DesignPatch,
  type DesignPatchOperation,
  type DesignProblem,
  type DesignProblemCode,
  type DesignTokenName,
  type SectionSetPropsOperation,
  type ThemeSetTokenOperation,
} from "./patch.js";
export {
  STRUCTURED_TREE_ADAPTER_ID,
  StructuredTreeDesignSourceAdapter,
  createStructuredTreeAdapter,
  createStructuredTreeDesignSourceAdapter,
  structuredTreeAdapter,
  structuredTreeDesignSourceAdapter,
} from "./structured-tree.js";

/** Integer alias matching the adapter-family convention. */
export { DESIGN_SOURCE_CONTRACT_VERSION as DESIGN_CONTRACT_VERSION } from "./source-adapter.js";
