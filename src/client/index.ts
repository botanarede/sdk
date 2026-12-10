/**
 * Client module barrel — framework-independent services over SDK Ports.
 *
 * Architecture: Port-based client services.
 */
export {
  BindingResolutionError,
  type BindingErrorCode,
  type BindingContext,
} from "./binding-resolution-error.js";

export {
  resolveBinding,
  resolveContent,
  requireContentPort,
  resolveWriteDocument,
  type DocumentBindingResult,
  type CollectionBindingResult,
  type ContentBindingResult,
  type BindingResult,
  type ResolveBindingOptions,
} from "./binding-service.js";

export {
  createClientServices,
  type ClientServices,
  type ClientServicesConfig,
} from "./client-services.js";

export {
  createCmsApiClient,
  bookableDays,
  type CmsApiClient,
  type CmsApiClientConfig,
  type FormDefinition,
  type SlotAvailabilityResponse,
  type SubmitResult,
  type ItemsQuery,
} from "./cms-api-client.js";
