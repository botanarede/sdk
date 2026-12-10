/**
 * CMS React Context — provides tenant configuration, client services,
 * and typed behavior dispatch to the React tree.
 *
 * Architecture: the React entry imports root only; typed dispatch results;
 * Port-based services, no provider imports.
 */
import { createContext, useContext } from "react";
import type { TenantConfiguration } from "../schema/index.js";
import type { ClientServices } from "../client/client-services.js";
import type {
  BehaviorPayload,
  BehaviorDispatchResult,
  BehaviorEnvironment,
} from "../behaviors/index.js";

// ---------------------------------------------------------------------------
// Context Value
// ---------------------------------------------------------------------------

/**
 * The value held in CMS React context.
 * Provides tenant config, client services, and typed behavior dispatch.
 */
export interface CmsContextValue {
  /** The active tenant configuration */
  readonly tenant: TenantConfiguration;
  /** Client services for data operations */
  readonly services: ClientServices;
  /** Typed behavior dispatch returning BehaviorDispatchResult (never throws) */
  readonly dispatch: (payload: BehaviorPayload) => Promise<BehaviorDispatchResult>;
  /** The raw behavior environment (for advanced use) */
  readonly environment: BehaviorEnvironment;
}

// ---------------------------------------------------------------------------
// React Context
// ---------------------------------------------------------------------------

/**
 * Internal React context. Consumers use the hooks (useTenant, useBehavior, etc.)
 * rather than accessing this directly.
 * @internal
 */
export const CmsContext = createContext<CmsContextValue | null>(null);

// ---------------------------------------------------------------------------
// Context Hook
// ---------------------------------------------------------------------------

/**
 * Internal hook to access the CMS context value.
 * Throws if used outside a CmsProvider.
 * @internal
 */
export function useCmsContext(): CmsContextValue {
  const ctx = useContext(CmsContext);
  if (ctx === null) {
    throw new Error(
      "useCmsContext must be used within a <CmsProvider>. " +
        "Wrap your component tree with <CmsProvider>.",
    );
  }
  return ctx;
}
