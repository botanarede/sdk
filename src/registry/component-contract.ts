/**
 * ComponentContract — typed generic component contract.
 *
 * Describes a component's capabilities without binding to any specific
 * React component or runtime framework. Used by the Component Registry
 * for compatibility checks during semantic validation.
 *
 * Architecture: immutable typed component registry.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Data Binding Support
// ---------------------------------------------------------------------------

/**
 * The types of data binding a component declares it can consume.
 * - "none": component does not use data bindings (direct props only)
 * - "collection": component can consume array data from a collection port
 * - "document": component can consume a single document from a document port
 * - "content": component can consume rendered content (e.g. markdown HTML)
 */
export const DataBindingSupportSchema = z.enum(["none", "collection", "document", "content"]);

export type DataBindingSupport = z.infer<typeof DataBindingSupportSchema>;

// ---------------------------------------------------------------------------
// Behavior Type (from the 8 documented kinds)
// ---------------------------------------------------------------------------

/**
 * The eight documented behavior kinds in the SDK.
 */
export const BehaviorTypeSchema = z.enum([
  "route-navigate",
  "hash-navigate",
  "external-link",
  "dialog-open",
  "dialog-close",
  "tab-sync",
  "toast",
  "fullscreen-media",
]);

export type BehaviorType = z.infer<typeof BehaviorTypeSchema>;

// ---------------------------------------------------------------------------
// Component Category
// ---------------------------------------------------------------------------

/**
 * Component category classification.
 */
export const ComponentCategorySchema = z.enum(["section", "connected", "content", "layout", "meta"]);

export type ComponentCategory = z.infer<typeof ComponentCategorySchema>;

// ---------------------------------------------------------------------------
// Capability Manifest: Interactions and Motion
// ---------------------------------------------------------------------------

/**
 * The closed list of client interactions a component may declare. Together with
 * `declaredBehaviors` and `motion` this forms the component capability manifest:
 * every component with client state declares its interactions here, and the
 * conformance gate requires a browser case for each declared interaction.
 */
export const InteractionTypeSchema = z.enum(["menu", "disclosure", "tabs", "dialog", "carousel", "gallery", "form"]);

export type InteractionType = z.infer<typeof InteractionTypeSchema>;

/** The closed list of motion a component may declare in its capability manifest. */
export const MotionTypeSchema = z.enum(["transition", "reveal"]);

export type MotionType = z.infer<typeof MotionTypeSchema>;

// ---------------------------------------------------------------------------
// Editable-field annotation
// ---------------------------------------------------------------------------

/**
 * The closed list of editable-field kinds an annotation may declare.
 *
 * `kind` describes the value an editor presents; it is descriptive metadata,
 * never a control or a validation rule.
 */
export const FieldKindSchema = z.enum([
  "text",
  "multiline",
  "markdown",
  "link",
  "contact-link",
  "image",
  "enum",
  "number",
  "boolean",
  "list",
]);

export type FieldKind = z.infer<typeof FieldKindSchema>;

/** Which concern of a component an editable field belongs to. */
export const FieldLayerSchema = z.enum(["content", "appearance", "behaviour"]);

export type FieldLayer = z.infer<typeof FieldLayerSchema>;

/**
 * Descriptive annotation of one configurable prop path.
 *
 * It carries `kind` and `layer` only. Labels and bounds stay out until a
 * consumer reads them; the server remains authoritative for what it accepts.
 */
export const FieldAnnotationSchema = z.object({
  kind: FieldKindSchema,
  layer: FieldLayerSchema,
});

export type FieldAnnotation = Readonly<z.infer<typeof FieldAnnotationSchema>>;

// ---------------------------------------------------------------------------
// Component Contract
// ---------------------------------------------------------------------------

/**
 * A typed Component Contract describing the capabilities and requirements
 * of a registered component. This is the value stored in the Component Registry.
 *
 * Contracts describe generic category, accepted configuration,
 * slots, supported data bindings, and declared behaviors.
 */
export interface ComponentContract {
  /** Generic category classification */
  readonly category: ComponentCategory;

  /**
   * Zod schema describing accepted configuration props.
   * Used for validation of section.props against the contract.
   */
  readonly configSchema: z.ZodType;

  /**
   * Allowed slot roles this component can be placed into.
   * An empty array means the component has no slot restrictions.
   */
  readonly slots: readonly string[];

  /**
   * Supported data binding type.
   * Declares what kind of data the component can consume from ports.
   */
  readonly dataBinding: DataBindingSupport;

  /**
   * Declared behaviors this component may dispatch.
   * Used for compatibility checks — does not enforce at runtime.
   */
  readonly declaredBehaviors: readonly BehaviorType[];

  /**
   * Client interactions this component holds state for (capability manifest).
   * Optional: an absent field reads as `[]`, so existing contracts and registry
   * extensions stay valid.
   */
  readonly interactions?: readonly InteractionType[];

  /**
   * Motion this component performs (capability manifest). Optional: an absent
   * field reads as `[]`.
   */
  readonly motion?: readonly MotionType[];

  /**
   * Editable-field annotations, keyed by prop path.
   *
   * A path names a property of `configSchema`, for example `ctaHref`,
   * `image.src` or `slides[].desktopImage`. Optional: an absent field reads as
   * "no annotation". This is descriptive metadata only.
   */
  readonly fields?: Readonly<Record<string, FieldAnnotation>>;
}
