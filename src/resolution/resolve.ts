/**
 * Page resolution — deterministic resolution of a configured route to a render plan.
 *
 * Takes a TenantConfiguration, a route string, and an optional ComponentRegistry,
 * and produces a ResolutionPlan describing the ordered renderable structure.
 *
 * Architecture: registry, deterministic resolution,
 * stable ordering, no mutation of caller inputs.
 */
import type { TenantConfiguration, Section, Layout } from "../schema/index.js";
import type { ComponentRegistry, BehaviorType } from "../registry/index.js";
import type {
  ResolutionPlan,
  ResolvedSlot,
  ResolvedInstance,
  ResolutionDiagnostic,
  ResolutionOptions,
} from "./resolution-plan.js";
import { resolveToken } from "./resolve-token.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Recursively freeze an object and all nested objects/arrays.
 */
function deepFreeze<T>(obj: T): T {
  if (obj === null || obj === undefined || typeof obj !== "object") {
    return obj;
  }
  Object.freeze(obj);
  for (const value of Object.values(obj as Record<string, unknown>)) {
    if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
      deepFreeze(value);
    }
  }
  return obj;
}

/**
 * Create an empty resolution plan with diagnostics.
 */
function emptyPlan(route: string, diagnostics: ResolutionDiagnostic[]): ResolutionPlan {
  return Object.freeze({
    pageId: "",
    route,
    layoutId: null,
    slots: Object.freeze([]),
    diagnostics: Object.freeze(diagnostics),
    empty: true,
  });
}

/**
 * Check if a feature is enabled in the configuration.
 * A feature reference that is not declared in features is treated as disabled.
 */
function isFeatureEnabled(featureKey: string | undefined, features: Readonly<Record<string, boolean>>): boolean {
  if (featureKey === undefined) return true;
  return features[featureKey] === true;
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

/**
 * Resolve a route to a deterministic render plan.
 *
 * - Finds the page matching the route.
 * - If the page is disabled by its feature gate, returns an empty plan with diagnostic.
 * - Resolves the layout and slot structure.
 * - Places sections into slots (non-strict: unreferenced → main; strict: → error diagnostic).
 * - Excludes feature-disabled sections with a diagnostic.
 * - Emits diagnostics for missing references without throwing.
 * - Never returns null, never throws for disabled/missing pages.
 *
 * @param config - Validated TenantConfiguration (caller-owned, not mutated)
 * @param route - The route to resolve (e.g., "/", "/about")
 * @param registry - Optional ComponentRegistry for behavior/binding resolution
 * @param options - Resolution options (strict mode)
 * @returns A frozen ResolutionPlan
 */
export function resolve(
  config: TenantConfiguration,
  route: string,
  registry?: ComponentRegistry,
  options: ResolutionOptions = {},
): ResolutionPlan {
  const strict = options.strict === true;
  const diagnostics: ResolutionDiagnostic[] = [];

  // --- Find the page matching the route ---
  const page = config.pages.find((p) => p.route === route);

  if (!page) {
    return emptyPlan(route, [
      {
        code: "PAGE_NOT_FOUND",
        message: `No page found for route "${route}"`,
        path: route,
      },
    ]);
  }

  // --- Check page feature gate ---
  if (!isFeatureEnabled(page.feature, config.features)) {
    return emptyPlan(route, [
      {
        code: "PAGE_DISABLED",
        message: `Page "${page.id}" is disabled by feature "${page.feature}"`,
        path: `pages.${page.id}`,
      },
    ]);
  }

  // --- Resolve layout ---
  let layout: Layout | undefined;
  let resolvedLayoutId: string | null = null;

  if (page.layoutId !== undefined) {
    layout = config.layouts.find((l) => l.id === page.layoutId);
    if (layout) {
      resolvedLayoutId = layout.id;
    } else {
      diagnostics.push({
        code: "MISSING_LAYOUT_REFERENCE",
        message: `Layout "${page.layoutId}" referenced by page "${page.id}" does not exist`,
        path: `pages.${page.id}.layoutId`,
      });
      // No implicit fallback for missing layout
      return emptyPlan(route, diagnostics);
    }
  }

  // --- Determine available slot ids ---
  const layoutSlotIds: string[] = layout ? layout.slots.map((s) => s.id) : ["main"];

  // --- Process sections into resolved instances ---
  const slotBuckets: Map<string, ResolvedInstance[]> = new Map();

  // Initialize buckets for declared layout slots
  for (const slotId of layoutSlotIds) {
    slotBuckets.set(slotId, []);
  }

  for (let secIdx = 0; secIdx < page.sections.length; secIdx++) {
    const section = page.sections[secIdx];

    // Check section feature gate
    if (!isFeatureEnabled(section.feature, config.features)) {
      diagnostics.push({
        code: "SECTION_DISABLED",
        message: `Section "${section.id}" is disabled by feature "${section.feature}"`,
        path: `pages.${page.id}.sections[${secIdx}]`,
      });
      continue;
    }

    // Check component reference in registry
    if (registry && !registry.has(section.type)) {
      diagnostics.push({
        code: "MISSING_COMPONENT_REFERENCE",
        message: `Component type "${section.type}" used in section "${section.id}" is not registered`,
        path: `pages.${page.id}.sections[${secIdx}].type`,
      });
      // Still include the instance (partial plan) but with empty behaviors
    }

    // Determine target slot
    const targetSlot = section.slot ?? "main";
    const slotExists = slotBuckets.has(targetSlot);

    if (!slotExists) {
      if (strict) {
        // In strict mode, unreferenced/unknown slot is an error
        diagnostics.push({
          code: "UNREFERENCED_SECTION_STRICT",
          message: `Section "${section.id}" targets slot "${targetSlot}" which does not exist in the layout; strict mode prevents append to main`,
          path: `pages.${page.id}.sections[${secIdx}].slot`,
        });
        continue;
      } else {
        // Non-strict: append to "main"
        if (!slotBuckets.has("main")) {
          slotBuckets.set("main", []);
        }
        // Check slot capability for the effective "main" target
        if (registry) {
          const contract = registry.get(section.type);
          if (contract && contract.slots.length > 0 && !contract.slots.includes("main")) {
            diagnostics.push({
              code: "UNSUPPORTED_SLOT",
              message: `Component "${section.type}" supports slots [${contract.slots.join(", ")}] but section "${section.id}" was appended to "main" (non-strict fallback)`,
              path: `pages.${page.id}.sections[${secIdx}].slot`,
            });
          }
        }
        const instance = resolveInstance(
          section,
          registry,
          diagnostics,
          options,
          `pages.${page.id}.sections[${secIdx}]`,
        );
        slotBuckets.get("main")!.push(instance);
        continue;
      }
    }

    // Check slot compatibility with registry
    if (registry) {
      const contract = registry.get(section.type);
      if (contract && contract.slots.length > 0 && !contract.slots.includes(targetSlot)) {
        diagnostics.push({
          code: "UNSUPPORTED_SLOT",
          message: `Component "${section.type}" supports slots [${contract.slots.join(", ")}] but section "${section.id}" targets slot "${targetSlot}"`,
          path: `pages.${page.id}.sections[${secIdx}].slot`,
        });
        // Still include the instance (diagnostic is a warning-level info)
      }
    }

    const instance = resolveInstance(section, registry, diagnostics, options, `pages.${page.id}.sections[${secIdx}]`);
    slotBuckets.get(targetSlot)!.push(instance);
  }

  // --- Build ordered slots ---
  const resolvedSlots: ResolvedSlot[] = [];
  for (const slotId of layoutSlotIds) {
    const instances = slotBuckets.get(slotId);
    if (instances && instances.length > 0) {
      resolvedSlots.push(
        Object.freeze({
          slotId,
          instances: Object.freeze(instances.map((i) => Object.freeze(i))),
        }),
      );
    }
  }

  // Also include "main" if it was created dynamically (non-strict fallback) and not in layout
  if (!layoutSlotIds.includes("main") && slotBuckets.has("main")) {
    const mainInstances = slotBuckets.get("main")!;
    if (mainInstances.length > 0) {
      resolvedSlots.push(
        Object.freeze({
          slotId: "main",
          instances: Object.freeze(mainInstances.map((i) => Object.freeze(i))),
        }),
      );
    }
  }

  const plan: ResolutionPlan = Object.freeze({
    pageId: page.id,
    route,
    layoutId: resolvedLayoutId,
    slots: Object.freeze(resolvedSlots),
    diagnostics: Object.freeze(diagnostics),
    empty: resolvedSlots.length === 0,
  });

  return plan;
}

/**
 * Resolve a single section into a ResolvedInstance.
 * When tokenContext is provided, $-prefixed string prop values are resolved.
 */
function resolveInstance(
  section: Section,
  registry: ComponentRegistry | undefined,
  diagnostics: ResolutionDiagnostic[],
  options: ResolutionOptions,
  sectionPath: string,
): ResolvedInstance {
  const contract = registry?.get(section.type);
  const declaredBehaviors: readonly BehaviorType[] = contract?.declaredBehaviors
    ? Object.freeze([...contract.declaredBehaviors])
    : Object.freeze([]);

  // Deep-copy props to avoid aliasing caller config
  const props: Record<string, unknown> = section.props ? structuredClone(section.props) : {};

  // Token resolution: resolve $-prefixed top-level string values
  if (options.tokenContext) {
    for (const key of Object.keys(props)) {
      const value = props[key];
      if (typeof value === "string" && value.startsWith("$")) {
        const tokenPath = value.slice(1); // strip "$" prefix
        const result = resolveToken(tokenPath, options.tokenContext);
        if (result.found) {
          props[key] = result.value;
        } else {
          // Keep original value, emit diagnostic
          diagnostics.push({
            code: "TOKEN_NOT_FOUND",
            message: result.diagnostic.message,
            path: `${sectionPath}.props.${key}`,
          });
        }
      }
    }
  }

  return deepFreeze({
    sectionId: section.id,
    componentType: section.type,
    props,
    binding: section.binding ? structuredClone(section.binding) : null,
    declaredBehaviors,
    ...(section.surface ? { surface: section.surface } : {}),
    ...(section.reveal && section.reveal !== "none" ? { reveal: section.reveal } : {}),
  });
}
