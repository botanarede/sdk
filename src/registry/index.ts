/**
 * Registry module barrel — component registry types and operations.
 */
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
} from "./component-contract.js";
export {
  DataBindingSupportSchema,
  BehaviorTypeSchema,
  ComponentCategorySchema,
  InteractionTypeSchema,
  MotionTypeSchema,
  FieldKindSchema,
  FieldLayerSchema,
  FieldAnnotationSchema,
} from "./component-contract.js";
export type { ContractMap, ComponentRegistry } from "./component-registry.js";
export { createRegistry, extendRegistry } from "./component-registry.js";
export type {
  JsonSchema,
  ComponentCapabilityManifest,
  ComponentDesignManifest,
  ThemeDesignManifest,
  RegistryDesignManifest,
} from "./design-manifest.js";
export { describeRegistry } from "./design-manifest.js";
export { RegistryCollisionError } from "./registry-collision-error.js";
export {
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
} from "./v1-contracts.js";
