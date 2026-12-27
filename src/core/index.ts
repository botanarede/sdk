/**
 * Root entry point — @botanarede/sdk
 *
 * Exports canonical schemas, types, and domain contracts.
 * Root never imports optional entries (react, components, theme, operations).
 * API contracts (ports included) live in `@botanarede/sdk/contracts`.
 */
export {
  TenantIdSchema,
  type TenantId,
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
  FieldSchemaSchema,
  type FieldSchema,
  InputSchemaSchema,
  type InputSchema,
  DeclarationSchema,
  type Declaration,
  DeclarationSetSchema,
  type DeclarationSet,
  BookingRuleSchema,
  type BookingRule,
  CollectionSchema,
  type Collection,
  CollectionSetSchema,
  type CollectionSet,
  ReportSchema,
  type Report,
  type ReportSection,
  ReportsConfigSchema,
  type ReportsConfig,
  SiteSettingsSchema,
  type SiteSettings,
  SiteDocumentSchema,
  type SiteDocument,
  ThemeSchema,
  type Theme,
  type ThemeFieldClass,
  type ThemeField,
  THEME_FIELD_CLASSES,
} from "../schema/index.js";

export {
  DataBindingSupportSchema,
  BehaviorTypeSchema,
  ComponentCategorySchema,
  InteractionTypeSchema,
  MotionTypeSchema,
  FieldKindSchema,
  FieldLayerSchema,
  FieldAnnotationSchema,
  createRegistry,
  extendRegistry,
  describeRegistry,
  RegistryCollisionError,
  ContactSectionContract,
  ContactTabsContract,
  EventGridContract,
  HeroCarouselContract,
  LunchSectionContract,
  MarkdownPageContract,
  MediaGalleryContract,
  MembersGridContract,
  MenuDisplayContract,
  PhotoGalleryContract,
  SiteFooterContract,
  StructuredDataContract,
  ContactSectionConnectedContract,
  ContactTabsAdvancedContract,
  RadarSectionContract,
  TextMediaContract,
  MenuListContract,
  CtaBannerContract,
  FloatingContactContract,
  ItemShowcaseContract,
  V1_COMPONENT_CONTRACTS,
} from "../registry/index.js";

export type {
  ComponentContract,
  DataBindingSupport,
  BehaviorType,
  ComponentCategory,
  InteractionType,
  MotionType,
  FieldKind,
  FieldLayer,
  FieldAnnotation,
  ContractMap,
  ComponentRegistry,
  JsonSchema,
  ComponentCapabilityManifest,
  ComponentDesignManifest,
  ThemeDesignManifest,
  RegistryDesignManifest,
} from "../registry/index.js";

export { validateTenantConfig, validate } from "../validation/index.js";
export type {
  ValidateOptions,
  ValidationResult,
  ValidationError,
  ValidationWarning,
  StructuralErrorCode,
  SemanticErrorCode,
  WarningCode,
} from "../validation/index.js";

export { TenantLifecycleError, JsonTenantRepository, GenerationService } from "../lifecycle/index.js";

export type {
  LifecycleOperation,
  LifecycleErrorCode,
  TenantRepository,
  TenantMetadata,
  ConfigGenerator,
  GenerateOptions,
  GenerationResult,
  GenerationSuccess,
  GenerationExhausted,
  GenerationServiceConfig,
} from "../lifecycle/index.js";

export { resolve, resolveToken } from "../resolution/index.js";

export type {
  ResolutionPlan,
  ResolvedSlot,
  ResolvedInstance,
  ResolutionDiagnostic,
  ResolutionDiagnosticCode,
  ResolutionOptions,
  TokenResult,
} from "../resolution/index.js";

export {
  BindingResolutionError,
  resolveBinding,
  resolveContent,
  createClientServices,
  createCmsApiClient,
  bookableDays,
} from "../client/index.js";

export type {
  CmsApiClient,
  CmsApiClientConfig,
  FormDefinition,
  SlotAvailabilityResponse,
  SubmitResult,
  ItemsQuery,
  BindingErrorCode,
  BindingContext,
  DocumentBindingResult,
  CollectionBindingResult,
  ContentBindingResult,
  BindingResult,
  ResolveBindingOptions,
  ClientServices,
  ClientServicesConfig,
} from "../client/index.js";

export {
  dispatchBehavior,
  InvalidBehaviorPayloadError,
  STATIC_BEHAVIOR_KINDS,
  TAB_SYNC_EVENT,
  TOAST_EVENT,
  RouteNavigatePayloadSchema,
  HashNavigatePayloadSchema,
  ExternalLinkPayloadSchema,
  DialogOpenPayloadSchema,
  DialogClosePayloadSchema,
  TabSyncPayloadSchema,
  ToastPayloadSchema,
  FullscreenMediaPayloadSchema,
} from "../behaviors/dispatch.js";

export type {
  RouteNavigatePayload,
  HashNavigatePayload,
  ExternalLinkPayload,
  DialogOpenPayload,
  DialogClosePayload,
  TabSyncPayload,
  ToastPayload,
  FullscreenMediaPayload,
  BehaviorPayload,
  BehaviorDispatchErrorContext,
  BehaviorDispatchErrorCode,
  BehaviorDispatchSuccess,
  BehaviorDispatchFailure,
  BehaviorDispatchResult,
  BehaviorEnvironment,
  BehaviorHandler,
} from "../behaviors/dispatch.js";

export { projectPublic, projectAdmin } from "../dto/index.js";

export type { PublicTenantDTO, PublicPageDTO, PublicSectionDTO, AdminTenantDTO } from "../dto/index.js";

export type { CmsComponentProps } from "./component-props.js";
export { imageAttributes, IMAGE_WIDTHS } from "./image.js";
export type { ImageLoader, ImageOptions, ImageAttributes } from "./image.js";
