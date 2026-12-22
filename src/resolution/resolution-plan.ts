/**
 * Resolution Plan types — the output of deterministic page resolution.
 *
 * A ResolutionPlan represents the fully resolved renderable structure for a
 * configured route: layout, ordered slots, component instances with resolved
 * props and bindings, and collected diagnostics.
 *
 * Architecture: component registry, deterministic resolution,
 * stable ordering, no mutation.
 */
import type { DataBinding, SurfaceName } from "../schema/index.js";
import type { BehaviorType } from "../registry/index.js";

// ---------------------------------------------------------------------------
// Resolution Diagnostic
// ---------------------------------------------------------------------------

/**
 * Diagnostic codes emitted during resolution.
 */
export type ResolutionDiagnosticCode =
  | "PAGE_NOT_FOUND"
  | "PAGE_DISABLED"
  | "SECTION_DISABLED"
  | "MISSING_LAYOUT_REFERENCE"
  | "MISSING_COMPONENT_REFERENCE"
  | "UNSUPPORTED_SLOT"
  | "UNREFERENCED_SECTION_STRICT"
  | "TOKEN_NOT_FOUND";

/**
 * A diagnostic emitted during page resolution.
 * Diagnostics never cause the resolution to throw.
 */
export interface ResolutionDiagnostic {
  /** Machine-readable diagnostic code */
  readonly code: ResolutionDiagnosticCode;
  /** Human-readable description */
  readonly message: string;
  /** Optional path to the source of the issue */
  readonly path?: string;
}

// ---------------------------------------------------------------------------
// Resolved Instance
// ---------------------------------------------------------------------------

/**
 * A resolved component instance ready for rendering.
 * Contains the component key, resolved props, binding, and declared behaviors.
 */
export interface ResolvedInstance {
  /** Section identifier from configuration */
  readonly sectionId: string;
  /** PascalCase component type key */
  readonly componentType: string;
  /** Resolved configuration props (after token resolution) */
  readonly props: Readonly<Record<string, unknown>>;
  /** Resolved data binding (if declared) */
  readonly binding: DataBinding | null;
  /** Declared behaviors from the component contract */
  readonly declaredBehaviors: readonly BehaviorType[];
  /** Surface variant from the section; present only when the section sets one. */
  readonly surface?: SurfaceName;
  /** Reveal from the section; present only for `fade` or `rise` (`none` and absent leave no key). */
  readonly reveal?: "fade" | "rise";
}

// ---------------------------------------------------------------------------
// Resolved Slot
// ---------------------------------------------------------------------------

/**
 * A resolved layout slot containing ordered component instances.
 */
export interface ResolvedSlot {
  /** Slot identifier */
  readonly slotId: string;
  /** Ordered resolved instances in this slot */
  readonly instances: readonly ResolvedInstance[];
}

// ---------------------------------------------------------------------------
// Resolution Plan
// ---------------------------------------------------------------------------

/**
 * The complete resolution plan for a configured page.
 *
 * Always a valid object — never null. When the page is disabled or not found,
 * the plan is empty (no slots, no instances) with a page-level diagnostic.
 */
export interface ResolutionPlan {
  /** The resolved page id (empty string for empty plans) */
  readonly pageId: string;
  /** The resolved route */
  readonly route: string;
  /** The resolved layout id (null if no layout) */
  readonly layoutId: string | null;
  /** Ordered resolved slots with their instances */
  readonly slots: readonly ResolvedSlot[];
  /** Collected diagnostics from the resolution process */
  readonly diagnostics: readonly ResolutionDiagnostic[];
  /** Whether the plan is empty (page disabled, not found, etc.) */
  readonly empty: boolean;
}

// ---------------------------------------------------------------------------
// Resolution Options
// ---------------------------------------------------------------------------

/**
 * Options controlling resolution behavior.
 */
export interface ResolutionOptions {
  /**
   * When true, unreferenced sections (no matching slot or no slot specified
   * when layout declares specific slots) produce a validation error diagnostic
   * instead of being appended to "main".
   *
   * Default: false (non-strict — unreferenced sections append to "main").
   */
  readonly strict?: boolean;

  /**
   * Token resolution context. When provided, string prop values starting with "$"
   * are treated as token references. The "$" prefix is stripped and the remainder
   * is resolved via resolveToken(). Missing tokens emit TOKEN_NOT_FOUND diagnostic.
   *
   * Example: props: { title: "$metadata.version" } with tokenContext: { metadata: { version: "1.0" } }
   * → resolves to props: { title: "1.0" }
   */
  readonly tokenContext?: Readonly<Record<string, unknown>>;
}
