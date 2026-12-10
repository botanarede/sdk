/**
 * BindingResolutionError — typed error for binding I/O failures.
 *
 * The binding service is the sole constructor of this error.
 * Native provider failures are preserved as `cause`.
 *
 * Architecture: binding errors preserve native failure as cause
 * with stable code and binding context.
 */

// ---------------------------------------------------------------------------
// Binding Error Codes
// ---------------------------------------------------------------------------

/**
 * Stable error codes for binding resolution failures.
 */
export type BindingErrorCode =
  | "DOCUMENT_LOAD_FAILED"
  | "COLLECTION_QUERY_FAILED"
  | "CONTENT_LOAD_FAILED"
  | "WRITE_FAILED"
  | "INVALID_BINDING_TYPE";

// ---------------------------------------------------------------------------
// Binding Context
// ---------------------------------------------------------------------------

/**
 * Context about the binding that was being resolved when the error occurred.
 */
export interface BindingContext {
  /** The binding type that was being resolved */
  readonly type: string;
  /** The path being accessed */
  readonly path: string;
  /** Optional section identifier that declared this binding */
  readonly sectionId?: string;
}

// ---------------------------------------------------------------------------
// BindingResolutionError
// ---------------------------------------------------------------------------

/**
 * Typed error thrown when a binding resolution fails due to a provider error.
 *
 * - `code`: stable machine-readable error code
 * - `bindingContext`: context about the binding being resolved
 * - `cause`: the original provider error (preserved unmodified)
 *
 * Error idiom: throw typed BindingResolutionError for runtime binding I/O failure.
 * Never throw for contractual absence (return null instead).
 */
export class BindingResolutionError extends Error {
  public readonly code: BindingErrorCode;
  public readonly bindingContext: BindingContext;

  constructor(
    code: BindingErrorCode,
    bindingContext: BindingContext,
    cause: unknown,
  ) {
    const message = `Binding resolution failed [${code}]: ${bindingContext.type} at "${bindingContext.path}"`;
    super(message, { cause });
    this.name = "BindingResolutionError";
    this.code = code;
    this.bindingContext = Object.freeze({ ...bindingContext });
  }
}
