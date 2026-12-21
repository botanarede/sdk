/**
 * Collected two-stage validation for Tenant Configuration.
 *
 * Stage 1 (Structural): Validates the configuration against the canonical Zod schema.
 *   - If structural errors exist, semantic checks are skipped entirely.
 *   - Structural issues are collected in stable path order.
 *
 * Stage 2 (Semantic): Validates cross-references and registry compatibility.
 *   - Missing page/layout references
 *   - Missing component type references against the registry
 *   - Unsupported data binding capabilities
 *   - Invalid feature flag references
 *
 * Architecture: collected validation; registry compatibility in semantic stage.
 * Stable output ordering. No mutation of caller inputs.
 */
import { TenantConfigurationSchema } from "../schema/index.js";
import type { TenantConfiguration } from "../schema/index.js";
import type { BehaviorType, ComponentRegistry } from "../registry/index.js";
import { STATIC_BEHAVIOR_KINDS } from "../behaviors/dispatch.js";
import type { ValidationResult, ValidationError, ValidationWarning } from "./validation-result.js";

// ---------------------------------------------------------------------------
// Structural Validation (Stage 1)
// ---------------------------------------------------------------------------

/**
 * Convert a Zod issue path array to a dot-notation string.
 * Array indices use bracket notation: "pages[0].sections[1].type"
 */
function formatPath(segments: (string | number)[]): string {
  if (segments.length === 0) return "";

  let result = "";
  for (const seg of segments) {
    if (typeof seg === "number") {
      result += `[${seg}]`;
    } else {
      result += result.length === 0 ? seg : `.${seg}`;
    }
  }
  return result;
}

/**
 * Map a Zod error code to a structural error code.
 */
function mapZodCode(zodCode: string): ValidationError["code"] {
  switch (zodCode) {
    case "invalid_type":
      return "INVALID_TYPE";
    case "too_small":
    case "too_big":
    case "invalid_string":
    case "invalid_enum_value":
      return "INVALID_FORMAT";
    default:
      // For unrecognized Zod codes, default to INVALID_FORMAT
      return "INVALID_FORMAT";
  }
}

/**
 * Perform structural validation: parse configuration with the canonical Zod schema.
 * Collects all structural issues in stable path order without throwing.
 */
function validateStructural(input: unknown): {
  parsed: TenantConfiguration | null;
  errors: ValidationError[];
} {
  const result = TenantConfigurationSchema.safeParse(input);

  if (result.success) {
    return { parsed: result.data, errors: [] };
  }

  // Collect Zod issues in their native order (which is stable path-order)
  const errors: ValidationError[] = result.error.issues.map((issue) => ({
    path: formatPath(issue.path as (string | number)[]),
    code: mapZodCode(issue.code),
    message: issue.message,
  }));

  return { parsed: null, errors };
}

// ---------------------------------------------------------------------------
// Semantic Validation (Stage 2)
// ---------------------------------------------------------------------------

/**
 * Perform semantic validation on a structurally valid configuration.
 * Checks cross-references and registry compatibility.
 * Only runs when structural validation produces zero errors.
 */
function validateSemantic(
  config: TenantConfiguration,
  registry?: ComponentRegistry,
  hostBehaviorKinds: readonly BehaviorType[] = [],
): { errors: ValidationError[]; warnings: ValidationWarning[] } {
  // Kinds a static site can dispatch: the static handlers plus any the host supplies itself.
  const handledKinds = new Set<string>([...STATIC_BEHAVIOR_KINDS, ...hostBehaviorKinds]);
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  // Build lookup sets from configuration
  const layoutIds = new Set(config.layouts.map((l) => l.id));
  const featureKeys = new Set(Object.keys(config.features));
  const referencedLayoutIds = new Set<string>();

  // ---------------------------------------------------------------------------
  // Check for duplicate IDs
  // ---------------------------------------------------------------------------
  const seenPageIds = new Set<string>();
  for (let pageIdx = 0; pageIdx < config.pages.length; pageIdx++) {
    const page = config.pages[pageIdx];
    if (seenPageIds.has(page.id)) {
      errors.push({
        path: `pages[${pageIdx}].id`,
        code: "DUPLICATE_PAGE_ID",
        message: `Duplicate page id "${page.id}"`,
      });
    }
    seenPageIds.add(page.id);
  }

  const seenLayoutIds = new Set<string>();
  for (let layoutIdx = 0; layoutIdx < config.layouts.length; layoutIdx++) {
    const layout = config.layouts[layoutIdx];
    if (seenLayoutIds.has(layout.id)) {
      errors.push({
        path: `layouts[${layoutIdx}].id`,
        code: "DUPLICATE_LAYOUT_ID",
        message: `Duplicate layout id "${layout.id}"`,
      });
    }
    seenLayoutIds.add(layout.id);
  }

  // Check for duplicate section IDs within each page
  for (let pageIdx = 0; pageIdx < config.pages.length; pageIdx++) {
    const page = config.pages[pageIdx];
    const seenSectionIds = new Set<string>();
    for (let secIdx = 0; secIdx < page.sections.length; secIdx++) {
      const section = page.sections[secIdx];
      if (seenSectionIds.has(section.id)) {
        errors.push({
          path: `pages[${pageIdx}].sections[${secIdx}].id`,
          code: "DUPLICATE_SECTION_ID",
          message: `Duplicate section id "${section.id}" in page "${page.id}"`,
        });
      }
      seenSectionIds.add(section.id);
    }
  }

  // Check for duplicate page routes
  const seenRoutes = new Set<string>();
  for (let pageIdx = 0; pageIdx < config.pages.length; pageIdx++) {
    const page = config.pages[pageIdx];
    if (seenRoutes.has(page.route)) {
      errors.push({
        path: `pages[${pageIdx}].route`,
        code: "DUPLICATE_PAGE_ROUTE",
        message: `Duplicate page route "${page.route}"`,
      });
    }
    seenRoutes.add(page.route);
  }

  // ---------------------------------------------------------------------------
  // Check page-level references
  // ---------------------------------------------------------------------------
  for (let pageIdx = 0; pageIdx < config.pages.length; pageIdx++) {
    const page = config.pages[pageIdx];
    const pagePath = `pages[${pageIdx}]`;

    // Check layoutId reference
    if (page.layoutId !== undefined) {
      referencedLayoutIds.add(page.layoutId);
      if (!layoutIds.has(page.layoutId)) {
        errors.push({
          path: `${pagePath}.layoutId`,
          code: "MISSING_LAYOUT_REFERENCE",
          message: `Layout "${page.layoutId}" referenced by page "${page.id}" does not exist`,
        });
      }
    }

    // Check page-level feature reference
    if (page.feature !== undefined && !featureKeys.has(page.feature)) {
      errors.push({
        path: `${pagePath}.feature`,
        code: "INVALID_FEATURE_REFERENCE",
        message: `Feature "${page.feature}" referenced by page "${page.id}" is not declared in features`,
      });
    }

    // Check section-level references
    for (let secIdx = 0; secIdx < page.sections.length; secIdx++) {
      const section = page.sections[secIdx];
      const sectionPath = `${pagePath}.sections[${secIdx}]`;

      // Check section feature reference
      if (section.feature !== undefined && !featureKeys.has(section.feature)) {
        errors.push({
          path: `${sectionPath}.feature`,
          code: "INVALID_FEATURE_REFERENCE",
          message: `Feature "${section.feature}" referenced by section "${section.id}" is not declared in features`,
        });
      }

      // Registry-based checks (only when registry is provided)
      if (registry) {
        // Check component type reference
        if (!registry.has(section.type)) {
          errors.push({
            path: `${sectionPath}.type`,
            code: "MISSING_COMPONENT_REFERENCE",
            message: `Component type "${section.type}" used in section "${section.id}" is not registered`,
          });
        } else {
          const contract = registry.get(section.type);
          if (contract) {
            // Check slot compatibility
            if (contract.slots.length > 0) {
              const effectiveSlot = section.slot ?? "main";
              if (!contract.slots.includes(effectiveSlot)) {
                errors.push({
                  path: `${sectionPath}.slot`,
                  code: "UNSUPPORTED_SLOT",
                  message: `Component "${section.type}" supports slots [${contract.slots.join(", ")}] but section "${section.id}" targets slot "${effectiveSlot}"`,
                });
              }
            }

            // Check props against configSchema
            if (section.props !== undefined) {
              const propsResult = contract.configSchema.safeParse(section.props);
              if (!propsResult.success) {
                for (const issue of propsResult.error.issues) {
                  const propsPath = formatPath(issue.path as (string | number)[]);
                  const fullPath = propsPath ? `${sectionPath}.props.${propsPath}` : `${sectionPath}.props`;
                  errors.push({
                    path: fullPath,
                    code: "INVALID_PROPS",
                    message: `Invalid props for component "${section.type}": ${issue.message}`,
                  });
                }
              }
            }

            // A declared behaviour with no handler would be a silent no-op: warn, never refuse.
            for (const kind of contract.declaredBehaviors) {
              if (!handledKinds.has(kind)) {
                warnings.push({
                  path: `${sectionPath}.type`,
                  code: "MISSING_BEHAVIOR_HANDLER",
                  message:
                    `Component "${section.type}" in section "${section.id}" declares behavior "${kind}" ` +
                    "with no static handler; supply one through extendBehaviorHandlers or a host environment",
                });
              }
            }

            // Check data binding compatibility
            if (section.binding) {
              const bindingType = section.binding.type;
              const supported = contract.dataBinding;

              if (supported === "none") {
                errors.push({
                  path: `${sectionPath}.binding`,
                  code: "UNSUPPORTED_DATA_BINDING",
                  message: `Component "${section.type}" does not support data bindings but section "${section.id}" declares a "${bindingType}" binding`,
                });
              } else if (supported !== bindingType && supported !== "content") {
                errors.push({
                  path: `${sectionPath}.binding`,
                  code: "UNSUPPORTED_DATA_BINDING",
                  message: `Component "${section.type}" supports "${supported}" binding but section "${section.id}" declares a "${bindingType}" binding`,
                });
              }
            }
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Check layout defaultComponent references against registry
  // ---------------------------------------------------------------------------
  if (registry) {
    for (let layoutIdx = 0; layoutIdx < config.layouts.length; layoutIdx++) {
      const layout = config.layouts[layoutIdx];
      for (let slotIdx = 0; slotIdx < layout.slots.length; slotIdx++) {
        const slot = layout.slots[slotIdx];
        if (slot.defaultComponent !== undefined && !registry.has(slot.defaultComponent)) {
          errors.push({
            path: `layouts[${layoutIdx}].slots[${slotIdx}].defaultComponent`,
            code: "MISSING_COMPONENT_REFERENCE",
            message: `Default component "${slot.defaultComponent}" in layout "${layout.id}" slot "${slot.id}" is not registered`,
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Warnings: unused layouts and features
  // ---------------------------------------------------------------------------
  for (let layoutIdx = 0; layoutIdx < config.layouts.length; layoutIdx++) {
    const layout = config.layouts[layoutIdx];
    if (!referencedLayoutIds.has(layout.id)) {
      warnings.push({
        path: `layouts[${layoutIdx}]`,
        code: "UNUSED_LAYOUT",
        message: `Layout "${layout.id}" is defined but not referenced by any page`,
      });
    }
  }

  // Collect all referenced features from pages and sections
  const referencedFeatures = new Set<string>();
  for (const page of config.pages) {
    if (page.feature !== undefined) referencedFeatures.add(page.feature);
    for (const section of page.sections) {
      if (section.feature !== undefined) referencedFeatures.add(section.feature);
    }
  }

  const sortedFeatureKeys = [...featureKeys].sort();
  for (const key of sortedFeatureKeys) {
    if (!referencedFeatures.has(key)) {
      warnings.push({
        path: `features.${key}`,
        code: "UNUSED_FEATURE",
        message: `Feature "${key}" is declared but not referenced by any page or section`,
      });
    }
  }

  return { errors, warnings };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Validate a Tenant Configuration using collected two-stage validation.
 *
 * This is the canonical public validation API.
 *
 * Stage 1 (Structural): Parses against the canonical Zod schema.
 * Stage 2 (Semantic): Checks cross-references and registry compatibility.
 *
 * If structural errors exist, semantic checks are skipped.
 * The function never throws for tenant data — all issues are collected.
 * Caller inputs are never mutated.
 *
 * @param input - The configuration to validate (unknown type; not assumed to be valid)
 * @param registry - Optional Component Registry for semantic compatibility checks
 * @returns A ValidationResult with valid, errors, and warnings
 */
export function validateTenantConfig(
  input: unknown,
  registry?: ComponentRegistry,
  options: { readonly hostBehaviorKinds?: readonly BehaviorType[] } = {},
): ValidationResult {
  // Stage 1: Structural
  const { parsed, errors: structuralErrors } = validateStructural(input);

  // If structural errors exist, skip semantic stage entirely
  if (parsed === null) {
    return Object.freeze({
      valid: false,
      errors: Object.freeze(structuralErrors),
      warnings: Object.freeze([]),
    });
  }

  // Stage 2: Semantic (only when structural passes)
  const { errors: semanticErrors, warnings } = validateSemantic(parsed, registry, options.hostBehaviorKinds);

  const allErrors = [...structuralErrors, ...semanticErrors];
  return Object.freeze({
    valid: allErrors.length === 0,
    errors: Object.freeze(allErrors),
    warnings: Object.freeze(warnings),
  });
}

/**
 * Options for the validate function.
 * @deprecated Use validateTenantConfig directly with an optional registry parameter.
 */
export interface ValidateOptions {
  /**
   * Optional Component Registry for semantic compatibility checks.
   * When provided, component references and data binding compatibility
   * are validated against the registry.
   */
  readonly registry?: ComponentRegistry;
  /** Behaviour kinds the host handles itself, beyond the static handlers. */
  readonly hostBehaviorKinds?: readonly BehaviorType[];
}

/**
 * Validate a Tenant Configuration (compatibility wrapper).
 *
 * @deprecated Use validateTenantConfig instead — the canonical public API.
 *
 * @param input - The configuration to validate (unknown type; not assumed to be valid)
 * @param options - Optional validation options (registry for semantic checks)
 * @returns A ValidationResult with valid, errors, and warnings
 */
export function validate(input: unknown, options: ValidateOptions = {}): ValidationResult {
  return validateTenantConfig(input, options.registry, { hostBehaviorKinds: options.hostBehaviorKinds });
}
