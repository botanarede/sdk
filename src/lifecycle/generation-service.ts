/**
 * Validated configuration generation service with finite retry.
 *
 * Orchestrates:
 * 1. Injected ConfigGenerator produces candidate configurations.
 * 2. Each candidate is validated using the public validate() function.
 * 3. The first valid candidate is persisted to the TenantRepository.
 * 4. Exhaustion (all attempts invalid) returns validation context.
 *
 * Architecture: uses the public validator; lifecycle operations.
 * Actionable failures with validation context on exhaustion.
 */
import { validate } from "../validation/index.js";
import type { ValidateOptions, ValidationResult } from "../validation/index.js";
import { TenantConfigurationSchema } from "../schema/index.js";
import type { TenantConfiguration } from "../schema/index.js";
import type { TenantRepository } from "./tenant-repository.js";

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

/**
 * Port interface for configuration generators (e.g., AI-powered).
 * Implementations produce candidate TenantConfigurations.
 */
export interface ConfigGenerator {
  /**
   * Generate a candidate tenant configuration.
   * May throw if the underlying service is unavailable.
   */
  generate(): Promise<unknown>;
}

/**
 * Options for a generation run.
 */
export interface GenerateOptions {
  /** Maximum number of attempts (must be a positive finite integer). */
  readonly maxAttempts: number;
  /** Optional validation options (e.g., registry for semantic checks). */
  readonly validateOptions?: ValidateOptions;
}

/**
 * Successful generation result.
 */
export interface GenerationSuccess {
  readonly success: true;
  /** The valid, persisted configuration. */
  readonly config: TenantConfiguration;
  /** Number of attempts used (1-based). */
  readonly attemptsUsed: number;
}

/**
 * Failed generation result (all attempts exhausted).
 */
export interface GenerationExhausted {
  readonly success: false;
  /** Number of attempts used. */
  readonly attemptsUsed: number;
  /** Validation result from the last candidate (if any reached validation). */
  readonly lastValidationResult: ValidationResult;
  /** Last error encountered (generator throw or persistence failure). */
  readonly lastError?: Error;
}

/**
 * Discriminated union for generation outcomes.
 */
export type GenerationResult = GenerationSuccess | GenerationExhausted;

// ---------------------------------------------------------------------------
// Service Implementation
// ---------------------------------------------------------------------------

/**
 * Configuration for the GenerationService.
 */
export interface GenerationServiceConfig {
  readonly generator: ConfigGenerator;
  readonly repository: TenantRepository;
}

/**
 * Orchestrates validated configuration generation with finite retry.
 *
 * Each attempt:
 * 1. Calls the injected generator.
 * 2. Validates the candidate with the public validator.
 * 3. If valid, persists to the repository and returns success.
 * 4. If all attempts exhausted, returns the last validation context.
 */
export class GenerationService {
  private readonly generator: ConfigGenerator;
  private readonly repository: TenantRepository;

  constructor(config: GenerationServiceConfig) {
    this.generator = config.generator;
    this.repository = config.repository;
  }

  async generate(options: GenerateOptions): Promise<GenerationResult> {
    const { maxAttempts, validateOptions } = options;

    // Guard: maxAttempts must be a positive finite integer
    if (!Number.isFinite(maxAttempts) || maxAttempts < 1 || !Number.isInteger(maxAttempts)) {
      throw new Error("maxAttempts must be a positive integer");
    }

    // Default validation result for the case where generator always throws
    let lastValidationResult: ValidationResult = Object.freeze({
      valid: false,
      errors: Object.freeze([]),
      warnings: Object.freeze([]),
    });
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      // Step 1: Generate candidate
      let candidate: unknown;
      try {
        candidate = await this.generator.generate();
      } catch (e) {
        lastError = e instanceof Error ? e : new Error(String(e));
        continue;
      }

      // Step 2: Validate candidate
      const validationResult = validate(candidate, validateOptions);
      lastValidationResult = validationResult;

      if (!validationResult.valid) {
        // Invalid candidate — continue to next attempt
        continue;
      }

      // Step 3: Persist the canonical parsed candidate (not the raw input)
      // TenantConfigurationSchema applies defaults and strips unknown properties.
      const parseResult = TenantConfigurationSchema.safeParse(candidate);
      if (!parseResult.success) {
        // Should not happen after validate() passes, but handle defensively
        lastError = new Error("Schema parse failed after validation passed");
        continue;
      }
      const canonicalConfig: TenantConfiguration = parseResult.data;

      try {
        const persisted = this.repository.create(canonicalConfig);
        return {
          success: true,
          config: persisted,
          attemptsUsed: attempt,
        };
      } catch (e) {
        // Persistence failure (e.g., duplicate tenantId) — treat as a failed attempt
        lastError = e instanceof Error ? e : new Error(String(e));
        continue;
      }
    }

    // All attempts exhausted
    return {
      success: false,
      attemptsUsed: maxAttempts,
      lastValidationResult,
      lastError,
    };
  }
}
