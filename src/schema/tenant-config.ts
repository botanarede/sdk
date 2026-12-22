/**
 * Canonical Tenant Configuration schemas.
 *
 * All runtime schemas for one configured site, including identity, features,
 * pages, layouts, sections, and operational metadata.
 *
 * Architecture: Zod 4 canonical schemas, strict identifiers,
 * case-sensitive PascalCase component keys, preserved source order,
 * no mutation.
 */
import { z } from "zod";
import { TenantIdSchema } from "./tenant-id.js";

// ---------------------------------------------------------------------------
// JSON-Safe Value
// ---------------------------------------------------------------------------

/**
 * A value that is guaranteed to be JSON-serializable.
 * Rejects bigint, undefined, functions, symbols, and cyclic objects.
 * Used wherever opaque configuration values pass through the schema boundary.
 */
const JsonPrimitive = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export const JsonSafeValueSchema = z.union([JsonPrimitive, z.array(z.any()), z.record(z.string(), z.any())]).refine(
  (val) => {
    try {
      return JSON.stringify(val) !== undefined;
    } catch {
      return false;
    }
  },
  {
    message: "Value must be JSON-serializable (no bigint, undefined, functions, symbols, or cycles)",
  },
);

export type JsonSafeValue = z.infer<typeof JsonSafeValueSchema>;

// ---------------------------------------------------------------------------
// Feature Flags
// ---------------------------------------------------------------------------

/**
 * Feature flags are an explicit Record<string, boolean>.
 * Keys must be declared; they are never inferred from page/section references.
 */
export const FeatureFlagsSchema = z.record(z.string(), z.boolean());

export type FeatureFlags = z.infer<typeof FeatureFlagsSchema>;

// ---------------------------------------------------------------------------
// Data Binding
// ---------------------------------------------------------------------------

/**
 * Data binding configuration for a section.
 * Specifies how the component receives dynamic data from a Port.
 */
export const DataBindingSchema = z.object({
  /** Binding type: collection or document */
  type: z.enum(["collection", "document"]),
  /** Collection or document path */
  path: z.string().min(1, "Binding path must not be empty"),
  /** Optional query parameters for collection bindings */
  query: z
    .object({
      limit: z.number().int().positive().optional(),
      orderBy: z.string().optional(),
      orderDirection: z.enum(["asc", "desc"]).optional(),
      where: z
        .array(
          z.object({
            field: z.string(),
            op: z.enum(["==", "!=", "<", "<=", ">", ">=", "in", "not-in", "array-contains"]),
            value: JsonSafeValueSchema,
          }),
        )
        .optional(),
    })
    .optional(),
  /** Whether this binding requires public read access (default: true) */
  publicRead: z.boolean().default(true),
});

export type DataBinding = z.infer<typeof DataBindingSchema>;

// ---------------------------------------------------------------------------
// Section
// ---------------------------------------------------------------------------

/**
 * Component type key: PascalCase identifier for matching against a Component Registry.
 */
const ComponentTypeSchema = z
  .string()
  .min(1, "Component type must not be empty")
  .regex(/^[A-Z][a-zA-Z0-9]*$/, "Component type must be PascalCase");

/**
 * Section surface names (closed set; more names are additive). The site theme defines the colours of each name
 * (`site.theme.surfaces`); a section only picks one.
 */
export const SURFACE_NAMES = ["primary", "secondary", "dark", "light"] as const;
export const SurfaceNameSchema = z.enum(SURFACE_NAMES);
export type SurfaceName = z.infer<typeof SurfaceNameSchema>;

/** Section reveal names (closed set): `none` is the default and switches nothing on. */
export const REVEAL_NAMES = ["none", "fade", "rise"] as const;
export type RevealName = (typeof REVEAL_NAMES)[number];

/**
 * A section is a configured instance of a component within a page.
 */
export const SectionSchema = z.object({
  /** Unique section identifier within the page */
  id: z.string().min(1, "Section id must not be empty"),
  /** Component type (PascalCase key into the Component Registry) */
  type: ComponentTypeSchema,
  /** Target slot in the layout (defaults to "main" during resolution) */
  slot: z.string().optional(),
  /** Component configuration props (passed to the component at render) */
  props: z.record(z.string(), JsonSafeValueSchema).optional(),
  /** Optional feature flag gate — section is included only when this feature is enabled */
  feature: z.string().optional(),
  /** Optional data binding configuration */
  binding: DataBindingSchema.optional(),
  /** Optional surface variant: the section is wrapped in `data-cms-surface` and takes that surface's theme colours. */
  surface: SurfaceNameSchema.optional(),
  /**
   * Optional reveal on scroll (`fade` or `rise`; `none` or absent changes nothing). It only takes effect when the
   * site theme sets `motion: "standard"`: the section is then wrapped in `data-cms-reveal`.
   */
  reveal: z.enum(REVEAL_NAMES).optional(),
});

export type Section = z.infer<typeof SectionSchema>;

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * Search and sharing metadata of a page. Framework
 * independent: a site renders it as head tags and JSON-LD blocks.
 */
export const PageSeoSchema = z.object({
  description: z.string().optional(),
  keywords: z.array(z.string()).optional(),
  /** Open Graph image: absolute URL or a path on the site. */
  image: z.object({ url: z.string().min(1), alt: z.string().default("") }).optional(),
  /** Keep the page out of search results and the sitemap (member area, login). */
  noindex: z.boolean().default(false),
  /** Structured-data objects rendered verbatim as `application/ld+json`. */
  jsonLd: z.array(z.record(z.string(), z.unknown())).default([]),
});

export type PageSeo = z.infer<typeof PageSeoSchema>;

/**
 * A page represents a configured route in the site.
 */
export const PageSchema = z.object({
  /** Unique page identifier */
  id: z.string().min(1, "Page id must not be empty"),
  /** Human-readable page title */
  title: z.string().min(1, "Page title must not be empty"),
  /** Route path for this page (must start with /) */
  route: z.string().regex(/^\//, "Route must start with /"),
  /** Optional layout reference (id of a layout in the configuration) */
  layoutId: z.string().optional(),
  /** Ordered sections for this page */
  sections: z.array(SectionSchema).default([]),
  /** Optional feature flag gate — page is excluded when this feature is disabled */
  feature: z.string().optional(),
  /** Optional search and sharing metadata */
  seo: PageSeoSchema.optional(),
});

export type Page = z.infer<typeof PageSchema>;

// ---------------------------------------------------------------------------
// Layout Slot
// ---------------------------------------------------------------------------

/**
 * A named slot within a layout that sections target.
 */
export const LayoutSlotSchema = z.object({
  /** Slot identifier */
  id: z.string().min(1, "Slot id must not be empty"),
  /** Optional default component type for this slot when empty */
  defaultComponent: ComponentTypeSchema.optional(),
});

export type LayoutSlot = z.infer<typeof LayoutSlotSchema>;

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

/**
 * A layout defines the structural arrangement of sections through named slots.
 */
export const LayoutSchema = z.object({
  /** Unique layout identifier */
  id: z.string().min(1, "Layout id must not be empty"),
  /** Named slots this layout supports */
  slots: z.array(LayoutSlotSchema).min(1, "Layout must have at least one slot"),
});

export type Layout = z.infer<typeof LayoutSchema>;

// ---------------------------------------------------------------------------
// Operational Metadata
// ---------------------------------------------------------------------------

/**
 * Operational metadata for the configuration.
 */
export const OperationalMetadataSchema = z.object({
  /** Configuration version string */
  version: z.string().min(1, "Version must not be empty"),
  /** ISO 8601 creation timestamp */
  createdAt: z.string().datetime("createdAt must be a valid ISO 8601 datetime"),
  /** ISO 8601 last update timestamp */
  updatedAt: z.string().datetime("updatedAt must be a valid ISO 8601 datetime").optional(),
  /** Optional description or notes */
  description: z.string().optional(),
});

export type OperationalMetadata = z.infer<typeof OperationalMetadataSchema>;

// ---------------------------------------------------------------------------
// Tenant Configuration (Full)
// ---------------------------------------------------------------------------

/**
 * Complete Tenant Configuration schema.
 * Canonical contract for one configured site.
 */
export const TenantConfigurationSchema = z.object({
  /** Strict tenant identifier */
  tenantId: TenantIdSchema,
  /** Human-readable site name */
  name: z.string().min(1, "Site name must not be empty"),
  /** Optional site description */
  description: z.string().optional(),
  /** Explicit feature flags */
  features: FeatureFlagsSchema.default({}),
  /** Page definitions (preserved source order) */
  pages: z.array(PageSchema).min(1, "Configuration must have at least one page"),
  /** Layout definitions */
  layouts: z.array(LayoutSchema).default([]),
  /** Operational metadata */
  metadata: OperationalMetadataSchema,
});

export type TenantConfiguration = z.infer<typeof TenantConfigurationSchema>;
