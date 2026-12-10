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
export const DataBindingSupportSchema = z.enum([
  "none",
  "collection",
  "document",
  "content",
]);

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
export const ComponentCategorySchema = z.enum([
  "section",
  "connected",
  "content",
  "layout",
  "meta",
]);

export type ComponentCategory = z.infer<typeof ComponentCategorySchema>;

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
}
