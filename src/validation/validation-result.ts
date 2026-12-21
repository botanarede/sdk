/**
 * Validation result types for collected two-stage validation.
 *
 * Architecture: collected errors in three buckets; never throw for tenant data.
 * Stable output ordering for identical inputs.
 */

// ---------------------------------------------------------------------------
// Validation Error
// ---------------------------------------------------------------------------

/**
 * Error codes for structural validation failures.
 */
export type StructuralErrorCode = "INVALID_TYPE" | "MISSING_REQUIRED" | "INVALID_FORMAT";

/**
 * Error codes for semantic validation failures.
 */
export type SemanticErrorCode =
  | "MISSING_LAYOUT_REFERENCE"
  | "MISSING_COMPONENT_REFERENCE"
  | "UNSUPPORTED_DATA_BINDING"
  | "UNSUPPORTED_SLOT"
  | "INVALID_PROPS"
  | "INVALID_FEATURE_REFERENCE"
  | "DUPLICATE_PAGE_ID"
  | "DUPLICATE_LAYOUT_ID"
  | "DUPLICATE_SECTION_ID"
  | "DUPLICATE_PAGE_ROUTE";

/**
 * Warning codes for non-fatal issues.
 */
export type WarningCode = "UNUSED_LAYOUT" | "UNUSED_FEATURE" | "MISSING_BEHAVIOR_HANDLER";

/**
 * A single validation error with stable path, machine-readable code, and message.
 */
export interface ValidationError {
  /** Dot-notation path to the invalid node (e.g. "pages[0].sections[1].type") */
  readonly path: string;
  /** Machine-readable error code */
  readonly code: StructuralErrorCode | SemanticErrorCode;
  /** Human-readable description of the issue */
  readonly message: string;
}

/**
 * A single validation warning for non-fatal issues.
 */
export interface ValidationWarning {
  /** Dot-notation path to the relevant node */
  readonly path: string;
  /** Machine-readable warning code */
  readonly code: WarningCode;
  /** Human-readable description */
  readonly message: string;
}

// ---------------------------------------------------------------------------
// Validation Result
// ---------------------------------------------------------------------------

/**
 * The result of a collected validation pass.
 *
 * - `valid`: true only when both structural and semantic stages produce zero errors.
 * - `errors`: all collected ValidationErrors (structural first, then semantic) in stable path order.
 * - `warnings`: all collected ValidationWarnings in stable order.
 *
 * The function never throws for tenant data.
 */
export interface ValidationResult {
  /** True only when zero errors exist */
  readonly valid: boolean;
  /** Collected errors in stable path order (structural first, then semantic) */
  readonly errors: readonly ValidationError[];
  /** Collected warnings in stable order */
  readonly warnings: readonly ValidationWarning[];
}
