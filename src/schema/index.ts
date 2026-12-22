/**
 * Schema module barrel — canonical tenant schemas and types.
 */
export { TenantIdSchema, type TenantId } from "./tenant-id.js";
export {
  JsonSafeValueSchema,
  type JsonSafeValue,
  FeatureFlagsSchema,
  type FeatureFlags,
  DataBindingSchema,
  type DataBinding,
  SectionSchema,
  type Section,
  SURFACE_NAMES,
  SurfaceNameSchema,
  type SurfaceName,
  REVEAL_NAMES,
  type RevealName,
  PageSchema,
  type Page,
  PageSeoSchema,
  type PageSeo,
  LayoutSlotSchema,
  type LayoutSlot,
  LayoutSchema,
  type Layout,
  OperationalMetadataSchema,
  type OperationalMetadata,
  TenantConfigurationSchema,
  type TenantConfiguration,
} from "./tenant-config.js";
export {
  FIELD_TYPES,
  type FieldType,
  FieldSchemaSchema,
  type FieldSchema,
  InputSchemaSchema,
  type InputSchema,
  OperationKindSchema,
  type OperationKind,
  EndpointOperationSchema,
  SubmitFormOperationSchema,
  OperationSchema,
  type Operation,
  DeclarationSchema,
  type Declaration,
  DeclarationSetSchema,
  type DeclarationSet,
  BookingRuleSchema,
  type BookingRule,
} from "./declarations.js";
export { CollectionSchema, type Collection, CollectionSetSchema, type CollectionSet } from "./collections.js";
export {
  ReportSectionSchema,
  type ReportSection,
  ReportSchema,
  type Report,
  ReportsConfigSchema,
  type ReportsConfig,
} from "./reports.js";
export {
  SiteSettingsSchema,
  type SiteSettings,
  SiteDocumentSchema,
  type SiteDocument,
  ThemeSchema,
  type Theme,
} from "./site-document.js";
