/**
 * Lifecycle module barrel — tenant configuration lifecycle operations.
 */
export {
  TenantLifecycleError,
  type LifecycleOperation,
  type LifecycleErrorCode,
} from "./tenant-lifecycle-error.js";

export type { TenantRepository, TenantMetadata } from "./tenant-repository.js";

export { JsonTenantRepository } from "./json-tenant-repository.js";

export {
  GenerationService,
  type ConfigGenerator,
  type GenerateOptions,
  type GenerationResult,
  type GenerationSuccess,
  type GenerationExhausted,
  type GenerationServiceConfig,
} from "./generation-service.js";
