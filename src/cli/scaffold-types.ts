/**
 * Scaffold Types — contracts for the project scaffolding service.
 *
 * Architecture: CLI scaffold with thin coordinator pattern.
 * Actionable failures with truthful reporting.
 * No partial writes on validation failure.
 */

// ---------------------------------------------------------------------------
// Template Selection
// ---------------------------------------------------------------------------

/**
 * Available template identifiers for project scaffolding.
 */
export type TemplateId = "hello-world";

// ---------------------------------------------------------------------------
// Scaffold Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration for scaffolding a new project.
 */
export interface ScaffoldConfig {
  /** Target directory for the new project (must be empty or non-existent) */
  readonly targetDir: string;
  /** Template to use for the initial tenant configuration */
  readonly template: TemplateId;
  /** Project name (used in package.json) */
  readonly projectName?: string;
}

// ---------------------------------------------------------------------------
// Scaffold Results
// ---------------------------------------------------------------------------

/**
 * Successful scaffold result.
 */
export interface ScaffoldSuccess {
  readonly ok: true;
  /** Absolute path to the scaffolded project */
  readonly projectDir: string;
  /** Template used */
  readonly template: TemplateId;
  /** Files created (relative to projectDir) */
  readonly filesCreated: readonly string[];
}

/**
 * Failed scaffold result.
 */
export interface ScaffoldFailure {
  readonly ok: false;
  /** Machine-readable error code */
  readonly code: ScaffoldFailureCode;
  /** Human-readable description */
  readonly message: string;
  /** Validation errors (when template validation fails) */
  readonly validationErrors?: readonly string[];
}

/**
 * Machine-readable failure codes for scaffold operations.
 */
export type ScaffoldFailureCode =
  | "DIRECTORY_NOT_EMPTY"
  | "TEMPLATE_NOT_FOUND"
  | "TEMPLATE_VALIDATION_FAILED"
  | "WRITE_FAILED";

/**
 * Discriminated union for scaffold operation results.
 */
export type ScaffoldResult = ScaffoldSuccess | ScaffoldFailure;
