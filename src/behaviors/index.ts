/**
 * Behaviours entry point — `@botanarede/sdk/behaviors`.
 *
 * The framework-free core: the typed behaviour vocabulary and dispatch, the
 * static handler registry written against ports, the capability-manifest
 * helpers and the conformance check. It imports only the root graph (registry
 * types), `/contracts` and `zod` — no framework and no `node:` built-in — so a
 * future `/vue` or `/angular` adapter is a thin layer over this same core, the
 * way `/react` is today.
 */
export {
  dispatchBehavior,
  isSameOriginPath,
  prefixBasePath,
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
  BehaviorHandler,
} from "./dispatch.js";

export {
  STATIC_BEHAVIOR_HANDLERS,
  BehaviorHandlerCollisionError,
  extendBehaviorHandlers,
  createStaticBehaviorHandlers,
  createStaticBehaviorEnvironment,
  createDomPorts,
  createDomNavigation,
  createDomScroll,
  createDomEvents,
  checkBehaviorConformance,
} from "./static-handlers.js";

export type {
  NavigationPort,
  ScrollPort,
  EventPort,
  BehaviorPorts,
  MissingBehaviorHandler,
  BehaviorConformance,
} from "./static-handlers.js";

export { getCapabilityManifest, declaredInteractions } from "./capability-manifest.js";
export type { CapabilityManifest } from "./capability-manifest.js";

export { createDomToastRegion } from "./toast-region.js";
export type { ToastPort, ToastMessage, ToastSeverity } from "./toast-region.js";
