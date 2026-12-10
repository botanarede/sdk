/**
 * Workflow Operations — onboarding and tenant-update workflows.
 *
 * Architecture: operational workflows with deterministic stage order.
 * Lifecycle operations with failure halt semantics.
 * Uses the existing validation API.
 * Actionable stage failures, truthful completion.
 * Testable through injected ports.
 *
 * Workflows compose identifier checks, lifecycle operations, validation,
 * and optional preview in deterministic order. Failure halts before later
 * effects while preserving the last valid stored configuration.
 */
import { validate } from "../validation/index.js";
import { TenantIdSchema } from "../schema/index.js";
import type { TenantConfiguration } from "../schema/index.js";
import type { TenantRepository } from "../lifecycle/tenant-repository.js";
import { TenantLifecycleError } from "../lifecycle/tenant-lifecycle-error.js";
import type { ComponentRegistry } from "../registry/component-registry.js";
import type { ProcessExecutor } from "./process-executor.js";
import type { FilesystemPort } from "./filesystem-port.js";
import type {
  OnboardConfig,
  UpdateConfig,
  OnboardResult,
  UpdateResult,
  WorkflowFailureCode,
} from "./workflow-types.js";
import { startPreview } from "./preview.js";

// ---------------------------------------------------------------------------
// Workflow Dependencies (injected for testability)
// ---------------------------------------------------------------------------

/**
 * Dependencies required by workflow operations.
 * All injected to enable process-stub testing.
 */
export interface WorkflowDependencies {
  /** Tenant repository for lifecycle operations */
  readonly tenantRepository: TenantRepository;
  /** Component registry for semantic validation */
  readonly registry: ComponentRegistry;
  /** Process executor (for preview spawn) */
  readonly processExecutor: ProcessExecutor;
  /** Filesystem port (for preview PID state) */
  readonly filesystem: FilesystemPort;
}

// ---------------------------------------------------------------------------
// Onboarding Workflow
// ---------------------------------------------------------------------------

/**
 * Execute the onboarding workflow.
 *
 * Deterministic stage order: validate-identifier → validate-configuration → create → preview.
 * Failure halts before later effects. If create has not been reached, no state is written.
 * Never throws — always resolves with a typed OnboardResult.
 *
 * @param config - Onboarding configuration with tenant data and options.
 * @param deps - Injected dependencies.
 * @returns OnboardResult — success or failure with stage context.
 */
export async function onboardTenant(
  config: OnboardConfig,
  deps: WorkflowDependencies,
): Promise<OnboardResult> {
  const tenantId = config.configuration.tenantId;
  const completedStages: string[] = [];

  // Pre-flight: if startPreview is requested but options are missing, fail early
  if (config.startPreview && !config.previewOptions) {
    return {
      ok: false,
      failure: {
        stage: "validate-configuration",
        code: "INVALID_WORKFLOW_CONFIGURATION",
        message: "startPreview is true but previewOptions is missing",
        tenantId: tenantId ?? "",
      },
      completedStages: [],
    };
  }

  // Stage 1: validate-identifier
  const idResult = TenantIdSchema.safeParse(tenantId);
  if (!idResult.success) {
    return {
      ok: false,
      failure: {
        stage: "validate-identifier",
        code: "INVALID_IDENTIFIER",
        message: `Invalid tenant identifier: "${tenantId}"`,
        tenantId: tenantId ?? "",
      },
      completedStages: [],
    };
  }
  completedStages.push("validate-identifier");

  // Stage 2: validate-configuration
  const validationResult = validate(config.configuration, { registry: deps.registry });
  if (!validationResult.valid) {
    const errorSummary = validationResult.errors
      .slice(0, 5)
      .map((e) => `${e.path}: ${e.message}`)
      .join("; ");
    return {
      ok: false,
      failure: {
        stage: "validate-configuration",
        code: "INVALID_CONFIGURATION",
        message: `Configuration has ${validationResult.errors.length} error(s): ${errorSummary}`,
        tenantId,
      },
      completedStages: [...completedStages],
    };
  }
  completedStages.push("validate-configuration");

  // Stage 3: create
  try {
    deps.tenantRepository.create(config.configuration);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Create operation failed";
    const code: WorkflowFailureCode = isDuplicateError(error)
      ? "DUPLICATE_TENANT"
      : "CREATE_FAILED";
    return {
      ok: false,
      failure: {
        stage: "create",
        code,
        message,
        tenantId,
      },
      completedStages: [...completedStages],
    };
  }
  completedStages.push("create");

  // Stage 4: optional preview
  let previewStarted = false;
  if (config.startPreview && config.previewOptions) {
    const previewResult = await startPreview(
      {
        tenantId,
        projectPath: config.previewOptions.projectPath,
        command: config.previewOptions.command,
        port: config.previewOptions.port,
        stateDir: config.previewOptions.stateDir,
        env: config.previewOptions.env,
      },
      {
        processExecutor: deps.processExecutor,
        filesystem: deps.filesystem,
      },
    );

    if (previewResult.action === "start-failed" || previewResult.action === "state-unreadable") {
      return {
        ok: false,
        failure: {
          stage: "preview",
          code: "PREVIEW_FAILED",
          message: previewResult.message,
          tenantId,
        },
        completedStages: [...completedStages],
      };
    }

    previewStarted =
      previewResult.action === "started" ||
      previewResult.action === "already-running";
    completedStages.push("preview");
  }

  return {
    ok: true,
    tenantId,
    completedStages: [...completedStages],
    previewStarted,
  };
}

// ---------------------------------------------------------------------------
// Update Workflow
// ---------------------------------------------------------------------------

/**
 * Execute the tenant-update workflow.
 *
 * Deterministic stage order: validate-identifier → read-existing → validate-merged → update → preview.
 * Failure halts before later effects preserving the last valid stored configuration.
 * Never throws — always resolves with a typed UpdateResult.
 *
 * @param config - Update configuration with tenant ID, partial data, and options.
 * @param deps - Injected dependencies.
 * @returns UpdateResult — success or failure with stage context.
 */
export async function updateTenant(
  config: UpdateConfig,
  deps: WorkflowDependencies,
): Promise<UpdateResult> {
  const { tenantId } = config;
  const completedStages: string[] = [];

  // Pre-flight: if startPreview is requested but options are missing, fail early
  if (config.startPreview && !config.previewOptions) {
    return {
      ok: false,
      failure: {
        stage: "validate-identifier",
        code: "INVALID_WORKFLOW_CONFIGURATION",
        message: "startPreview is true but previewOptions is missing",
        tenantId: tenantId ?? "",
      },
      completedStages: [],
    };
  }

  // Stage 1: validate-identifier
  const idResult = TenantIdSchema.safeParse(tenantId);
  if (!idResult.success) {
    return {
      ok: false,
      failure: {
        stage: "validate-identifier",
        code: "INVALID_IDENTIFIER",
        message: `Invalid tenant identifier: "${tenantId}"`,
        tenantId: tenantId ?? "",
      },
      completedStages: [],
    };
  }
  completedStages.push("validate-identifier");

  // Stage 2: read-existing
  let existing: TenantConfiguration | null;
  try {
    existing = deps.tenantRepository.read(tenantId);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Read operation failed";
    // Distinguish TENANT_NOT_FOUND lifecycle errors from generic read failures
    const code: WorkflowFailureCode =
      error instanceof TenantLifecycleError && error.code === "TENANT_NOT_FOUND"
        ? "TENANT_NOT_FOUND"
        : "READ_FAILED";
    return {
      ok: false,
      failure: {
        stage: "read-existing",
        code,
        message,
        tenantId,
      },
      completedStages: [...completedStages],
    };
  }

  if (existing === null) {
    return {
      ok: false,
      failure: {
        stage: "read-existing",
        code: "TENANT_NOT_FOUND",
        message: `Tenant "${tenantId}" not found`,
        tenantId,
      },
      completedStages: [...completedStages],
    };
  }
  completedStages.push("read-existing");

  // Stage 3: validate-merged (simulate merge and validate)
  const merged = simulateMerge(existing, config.partial);
  const validationResult = validate(merged, { registry: deps.registry });
  if (!validationResult.valid) {
    const errorSummary = validationResult.errors
      .slice(0, 5)
      .map((e) => `${e.path}: ${e.message}`)
      .join("; ");
    return {
      ok: false,
      failure: {
        stage: "validate-merged",
        code: "INVALID_CONFIGURATION",
        message: `Merged configuration has ${validationResult.errors.length} error(s): ${errorSummary}`,
        tenantId,
      },
      completedStages: [...completedStages],
    };
  }
  completedStages.push("validate-merged");

  // Stage 4: update (write the validated merge to storage)
  try {
    deps.tenantRepository.update(tenantId, config.partial);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Update operation failed";
    return {
      ok: false,
      failure: {
        stage: "update",
        code: "UPDATE_FAILED",
        message,
        tenantId,
      },
      completedStages: [...completedStages],
    };
  }
  completedStages.push("update");

  // Stage 5: optional preview
  let previewStarted = false;
  if (config.startPreview && config.previewOptions) {
    const previewResult = await startPreview(
      {
        tenantId,
        projectPath: config.previewOptions.projectPath,
        command: config.previewOptions.command,
        port: config.previewOptions.port,
        stateDir: config.previewOptions.stateDir,
        env: config.previewOptions.env,
      },
      {
        processExecutor: deps.processExecutor,
        filesystem: deps.filesystem,
      },
    );

    if (previewResult.action === "start-failed" || previewResult.action === "state-unreadable") {
      return {
        ok: false,
        failure: {
          stage: "preview",
          code: "PREVIEW_FAILED",
          message: previewResult.message,
          tenantId,
        },
        completedStages: [...completedStages],
      };
    }

    previewStarted =
      previewResult.action === "started" ||
      previewResult.action === "already-running";
    completedStages.push("preview");
  }

  return {
    ok: true,
    tenantId,
    completedStages: [...completedStages],
    previewStarted,
  };
}

// ---------------------------------------------------------------------------
// Internal Utilities
// ---------------------------------------------------------------------------

/**
 * Simulate a deep-merge of a partial into an existing configuration.
 * Used to validate the merged result BEFORE persisting.
 * Does not mutate either input.
 */
function simulateMerge(
  existing: TenantConfiguration,
  partial: Partial<TenantConfiguration>,
): TenantConfiguration {
  return deepMerge(existing, partial);
}

/**
 * Deep-merge source into target (same algorithm as JsonTenantRepository).
 */
function deepMerge<T extends Record<string, unknown>>(
  target: T,
  source: Partial<T>,
): T {
  const result = structuredClone(target);

  for (const key of Object.keys(source) as Array<keyof T>) {
    const sourceVal = source[key];
    const targetVal = result[key];

    if (
      sourceVal !== null &&
      sourceVal !== undefined &&
      typeof sourceVal === "object" &&
      !Array.isArray(sourceVal) &&
      targetVal !== null &&
      targetVal !== undefined &&
      typeof targetVal === "object" &&
      !Array.isArray(targetVal)
    ) {
      (result as Record<string, unknown>)[key as string] = deepMerge(
        targetVal as Record<string, unknown>,
        sourceVal as Record<string, unknown>,
      );
    } else {
      (result as Record<string, unknown>)[key as string] = structuredClone(sourceVal);
    }
  }

  return result;
}

/**
 * Check if an error is a duplicate-tenant lifecycle error.
 */
function isDuplicateError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code: string }).code === "DUPLICATE_TENANT"
  );
}
