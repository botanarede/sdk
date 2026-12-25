/**
 * Connector contracts: shapes only. No network code, no endpoint, no provider, host or platform name.
 * Framework-free; imports only `zod`.
 */
export {
  CONNECTOR_CONTRACT_VERSION,
  ADAPTER_ID_PATTERN,
  ConnectorManifestError,
  ConnectorManifestSchema,
  defineConnectorManifest,
  parseConnectorConfig,
} from "./manifest.js";
export type { ConnectorConfigResult, ConnectorManifest } from "./manifest.js";
export { CONNECTOR_FIELD_TYPES, ConnectorFieldSchema, ENDPOINT_ID_PATTERN, FIELD_KEY_PATTERN } from "./fields.js";
export type { ConnectorConfigError, ConnectorField, ConnectorFieldType } from "./fields.js";
export {
  CAPABILITY_EFFECTS,
  CAPABILITY_ID_PATTERN,
  CapabilityCatalogueSchema,
  CapabilityEntrySchema,
  CapabilityIdSchema,
} from "./catalogue.js";
export type { CapabilityEffect, CapabilityEntry, CapabilityId } from "./catalogue.js";
export {
  LIST_PAGE_SIZE_DEFAULT,
  LIST_PAGE_SIZE_MAX,
  ListInputSchema,
  listOutputSchema,
  normalizeListInput,
} from "./list.js";
export type { ListInput, ListPage } from "./list.js";
export { CONNECTOR_CONFIG_ERROR_CODES, CONNECTOR_ERROR_CODES, ConnectorErrorCodeSchema } from "./errors.js";
export type { ConnectorConfigErrorCode, ConnectorErrorCode } from "./errors.js";
export type { ConnectorContext, ConnectorFetch, ConnectorFetchInit, ConnectorFetchResult } from "./fetch.js";
export { STUDIO_CAPABILITIES } from "./studio.js";
export type { StudioCapabilityId, StudioSystemPort, StudioTestReadResult } from "./studio.js";
export { MESSAGING_CAPABILITIES } from "./messaging.js";
export type {
  MessagingCapabilityId,
  MessagingChannelPort,
  MessagingInboundSummary,
  MessagingTestSendResult,
} from "./messaging.js";
export { MODEL_CAPABILITIES } from "./model.js";
export type { ModelCapabilityId, ModelGatewayPort, ModelRunInput, ModelRunRequest, ModelRunResult } from "./model.js";
