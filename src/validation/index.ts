/**
 * Validation module barrel — collected two-stage validation.
 */
export type {
  ValidationResult,
  ValidationError,
  ValidationWarning,
  StructuralErrorCode,
  SemanticErrorCode,
  WarningCode,
} from "./validation-result.js";
export { validateTenantConfig, validate } from "./validate.js";
export type { ValidateOptions } from "./validate.js";
