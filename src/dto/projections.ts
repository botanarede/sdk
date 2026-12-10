/**
 * DTO Projection Types and Functions.
 *
 * Pure functions that project a TenantConfiguration into context-specific
 * views: Public (render-safe) and Admin (administration metadata included).
 *
 * Architecture: projections perform no authorization or I/O.
 * Authorization is the caller's responsibility.
 *
 * Input is never mutated. Output is a fresh object graph.
 * Public projection excludes all private/admin data.
 */
import type {
  TenantConfiguration,
  Section,
  Layout,
  FeatureFlags,
} from "../schema/index.js";

// ---------------------------------------------------------------------------
// Public DTO
// ---------------------------------------------------------------------------

/**
 * A section as visible in the public DTO.
 * Same structure as Section but guaranteed to be render-safe.
 */
export interface PublicSectionDTO {
  readonly id: string;
  readonly type: string;
  readonly slot?: string;
  readonly props?: Record<string, unknown>;
  readonly feature?: string;
  readonly binding?: {
    readonly type: "collection" | "document";
    readonly path: string;
    readonly query?: {
      readonly limit?: number;
      readonly orderBy?: string;
      readonly orderDirection?: "asc" | "desc";
      readonly where?: ReadonlyArray<{
        readonly field: string;
        readonly op: string;
        readonly value: unknown;
      }>;
    };
  };
}

/**
 * A page as visible in the public DTO.
 */
export interface PublicPageDTO {
  readonly id: string;
  readonly title: string;
  readonly route: string;
  readonly layoutId?: string;
  readonly sections: PublicSectionDTO[];
  readonly feature?: string;
}

/**
 * Public DTO — render-safe projection of a Tenant Configuration.
 *
 * Contains only the fields needed for client-side rendering:
 * - Identity (tenantId, name)
 * - Feature flags
 * - Pages with their public sections
 * - Layouts
 *
 * Excludes: operational metadata, description, credential material.
 */
export interface PublicTenantDTO {
  readonly tenantId: string;
  readonly name: string;
  readonly features: FeatureFlags;
  readonly pages: PublicPageDTO[];
  readonly layouts: Array<{
    readonly id: string;
    readonly slots: Array<{ readonly id: string; readonly defaultComponent?: string }>;
  }>;
}

// ---------------------------------------------------------------------------
// Admin DTO
// ---------------------------------------------------------------------------

/**
 * Admin DTO — includes administration metadata without credential material.
 *
 * Contains everything the public DTO has plus:
 * - Operational metadata (version, timestamps, description)
 * - Site description
 * - All sections (including private bindings)
 *
 * Authorization is the caller's responsibility.
 * This function performs no authorization or I/O.
 */
export interface AdminTenantDTO {
  readonly tenantId: string;
  readonly name: string;
  readonly description?: string;
  readonly features: FeatureFlags;
  readonly pages: Array<{
    readonly id: string;
    readonly title: string;
    readonly route: string;
    readonly layoutId?: string;
    readonly sections: Section[];
    readonly feature?: string;
  }>;
  readonly layouts: Array<{
    readonly id: string;
    readonly slots: Array<{ readonly id: string; readonly defaultComponent?: string }>;
  }>;
  readonly metadata: {
    readonly version: string;
    readonly createdAt: string;
    readonly updatedAt?: string;
    readonly description?: string;
  };
}

// ---------------------------------------------------------------------------
// Projection Functions
// ---------------------------------------------------------------------------

/**
 * Projects a TenantConfiguration into a public, render-safe DTO.
 *
 * - Allow-lists only render-safe fields.
 * - Excludes operational metadata, description, and credential material.
 * - Filters out sections with `binding.publicRead === false`.
 * - Does not mutate the input (deep copy of nested structures).
 * - Performs no I/O or authorization.
 */
export function projectPublic(config: TenantConfiguration): PublicTenantDTO {
  return {
    tenantId: config.tenantId,
    name: config.name,
    features: { ...config.features },
    pages: config.pages.map((page) => ({
      id: page.id,
      title: page.title,
      route: page.route,
      ...(page.layoutId !== undefined ? { layoutId: page.layoutId } : {}),
      sections: filterPublicSections(page.sections),
      ...(page.feature !== undefined ? { feature: page.feature } : {}),
    })),
    layouts: copyLayouts(config.layouts),
  };
}

/**
 * Projects a TenantConfiguration into an admin DTO.
 *
 * - Includes operational metadata (version, timestamps, description).
 * - Includes site description.
 * - Includes all sections (including private bindings).
 * - Does not expose credential material.
 * - Does not mutate the input (deep copy of nested structures).
 * - Performs no authorization or I/O.
 */
export function projectAdmin(config: TenantConfiguration): AdminTenantDTO {
  return {
    tenantId: config.tenantId,
    name: config.name,
    ...(config.description !== undefined ? { description: config.description } : {}),
    features: { ...config.features },
    pages: config.pages.map((page) => ({
      id: page.id,
      title: page.title,
      route: page.route,
      ...(page.layoutId !== undefined ? { layoutId: page.layoutId } : {}),
      sections: page.sections.map(deepCopySection),
      ...(page.feature !== undefined ? { feature: page.feature } : {}),
    })),
    layouts: copyLayouts(config.layouts),
    metadata: {
      version: config.metadata.version,
      createdAt: config.metadata.createdAt,
      ...(config.metadata.updatedAt !== undefined
        ? { updatedAt: config.metadata.updatedAt }
        : {}),
      ...(config.metadata.description !== undefined
        ? { description: config.metadata.description }
        : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Internal Helpers
// ---------------------------------------------------------------------------

/**
 * Deep-copies a section to ensure no shared references with the input.
 */
function deepCopySection(section: Section): Section {
  return {
    id: section.id,
    type: section.type,
    ...(section.slot !== undefined ? { slot: section.slot } : {}),
    ...(section.props !== undefined
      ? { props: JSON.parse(JSON.stringify(section.props)) }
      : {}),
    ...(section.feature !== undefined ? { feature: section.feature } : {}),
    ...(section.binding !== undefined
      ? { binding: JSON.parse(JSON.stringify(section.binding)) }
      : {}),
  };
}

/**
 * Deep-copies layouts to ensure no shared references with the input.
 */
function copyLayouts(layouts: Layout[]) {
  return layouts.map((layout) => ({
    id: layout.id,
    slots: layout.slots.map((slot) => ({
      id: slot.id,
      ...(slot.defaultComponent !== undefined
        ? { defaultComponent: slot.defaultComponent }
        : {}),
    })),
  }));
}

/**
 * Filters sections to only those safe for public rendering.
 * Sections with `binding.publicRead === false` are excluded.
 * Deep-copies all nested objects.
 */
function filterPublicSections(sections: Section[]): PublicSectionDTO[] {
  return sections
    .filter((section) => {
      // Exclude sections with private bindings
      if (section.binding && section.binding.publicRead === false) {
        return false;
      }
      return true;
    })
    .map((section) => {
      const dto: PublicSectionDTO = {
        id: section.id,
        type: section.type,
        ...(section.slot !== undefined ? { slot: section.slot } : {}),
        ...(section.props !== undefined
          ? { props: JSON.parse(JSON.stringify(section.props)) }
          : {}),
        ...(section.feature !== undefined ? { feature: section.feature } : {}),
        ...(section.binding !== undefined
          ? {
              binding: {
                type: section.binding.type,
                path: section.binding.path,
                ...(section.binding.query !== undefined
                  ? { query: JSON.parse(JSON.stringify(section.binding.query)) }
                  : {}),
              },
            }
          : {}),
      };
      return dto;
    });
}
