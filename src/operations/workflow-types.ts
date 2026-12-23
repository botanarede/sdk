/**
 * Workflow Types — contracts for onboarding and tenant-update workflows.
 *
 * Architecture: operational workflows with deterministic stage order.
 * Lifecycle operations with failure halt semantics.
 * Actionable stage failures preserving last valid state.
 *
 * Workflows compose identifier checks, lifecycle operations, validation,
 * and optional preview in deterministic order. Failure halts before later
 * effects while preserving the last valid stored configuration.
 */
import type { TenantConfiguration } from "../schema/index.js";
import type { ProcessCommand } from "./process-executor.js";

// ---------------------------------------------------------------------------
// Workflow Stages
// ---------------------------------------------------------------------------

/**
 * Ordered stages of the onboarding workflow.
 */
export type OnboardStage = "validate-identifier" | "validate-configuration" | "create" | "preview";

/**
 * Ordered stages of the update workflow.
 */
export type UpdateStage = "validate-identifier" | "read-existing" | "validate-merged" | "update" | "preview";

// ---------------------------------------------------------------------------
// Workflow Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration for the onboarding workflow.
 * Creates a new tenant with validated configuration.
 */
export interface OnboardConfig {
  /** The complete tenant configuration to onboard */
  readonly configuration: TenantConfiguration;
  /** Whether to start preview after successful onboarding */
  readonly startPreview?: boolean;
  /** Preview options (required if startPreview is true) */
  readonly previewOptions?: {
    readonly projectPath: string;
    /** Command line of the preview process (see `PreviewConfig.command`). */
    readonly command: ProcessCommand;
    readonly port?: number;
    readonly env?: Readonly<Record<string, string>>;
    readonly stateDir: string;
  };
}

/**
 * Configuration for the tenant-update workflow.
 * Updates an existing tenant with validated partial changes.
 */
export interface UpdateConfig {
  /** The tenant to update */
  readonly tenantId: string;
  /** Partial configuration to deep-merge into existing */
  readonly partial: Partial<TenantConfiguration>;
  /** Whether to start preview after successful update */
  readonly startPreview?: boolean;
  /** Preview options (required if startPreview is true) */
  readonly previewOptions?: {
    readonly projectPath: string;
    /** Command line of the preview process (see `PreviewConfig.command`). */
    readonly command: ProcessCommand;
    readonly port?: number;
    readonly env?: Readonly<Record<string, string>>;
    readonly stateDir: string;
  };
}

// ---------------------------------------------------------------------------
// Workflow Results
// ---------------------------------------------------------------------------

/**
 * Stage failure context for workflows.
 */
export interface WorkflowStageFailure<TStage extends string = string> {
  /** The stage that failed */
  readonly stage: TStage;
  /** Machine-readable error code */
  readonly code: WorkflowFailureCode;
  /** Human-readable description of the failure */
  readonly message: string;
  /** The tenant involved */
  readonly tenantId: string;
}

/**
 * Machine-readable failure codes for workflow stages.
 */
export type WorkflowFailureCode =
  | "INVALID_IDENTIFIER"
  | "INVALID_CONFIGURATION"
  | "INVALID_WORKFLOW_CONFIGURATION"
  | "DUPLICATE_TENANT"
  | "TENANT_NOT_FOUND"
  | "READ_FAILED"
  | "CREATE_FAILED"
  | "UPDATE_FAILED"
  | "PREVIEW_FAILED";

/**
 * Successful workflow result.
 */
export interface WorkflowSuccess {
  readonly ok: true;
  /** The tenant that was processed */
  readonly tenantId: string;
  /** Stages that completed successfully (in order) */
  readonly completedStages: readonly string[];
  /** Whether preview was started */
  readonly previewStarted: boolean;
}

/**
 * Failed workflow result — halted at a specific stage.
 */
export interface WorkflowFailure<TStage extends string = string> {
  readonly ok: false;
  /** Stage failure context */
  readonly failure: WorkflowStageFailure<TStage>;
  /** Stages that completed before the failure */
  readonly completedStages: readonly string[];
}

/**
 * Discriminated union for onboarding workflow results.
 */
export type OnboardResult = WorkflowSuccess | WorkflowFailure<OnboardStage>;

/**
 * Discriminated union for update workflow results.
 */
export type UpdateResult = WorkflowSuccess | WorkflowFailure<UpdateStage>;
