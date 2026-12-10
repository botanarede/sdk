/**
 * Behaviors module barrel — typed behavior vocabulary and dispatch.
 */
export {
  dispatchBehavior,
  RouteNavigatePayloadSchema,
  HashNavigatePayloadSchema,
  ExternalLinkPayloadSchema,
  DialogOpenPayloadSchema,
  DialogClosePayloadSchema,
  TabSyncPayloadSchema,
  ToastPayloadSchema,
  FullscreenMediaPayloadSchema,
} from "./dispatch.js";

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
} from "./dispatch.js";
