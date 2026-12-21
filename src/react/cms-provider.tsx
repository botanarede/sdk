/**
 * CmsProvider — top-level React provider for the CMS SDK.
 *
 * Provides tenant configuration, client services, and typed behavior dispatch
 * to the entire React tree.
 *
 * Architecture: the React entry imports root only; typed dispatch;
 * Port-based services without provider imports.
 */
import { createElement, useMemo } from "react";
import type { ReactNode } from "react";
import type { TenantConfiguration } from "../schema/index.js";
import type { ClientServices } from "../client/client-services.js";
import type { BehaviorPayload, BehaviorDispatchResult, BehaviorEnvironment } from "../behaviors/dispatch.js";
import { dispatchBehavior } from "../behaviors/dispatch.js";
import { CmsContext, type CmsContextValue } from "./cms-context.js";
import { useStaticBehaviorEnvironment } from "./use-static-behavior-environment.js";

// ---------------------------------------------------------------------------
// Provider Props
// ---------------------------------------------------------------------------

/**
 * Props for the CmsProvider component.
 */
export interface CmsProviderProps {
  /** Tenant configuration for the current site */
  readonly tenant: TenantConfiguration;
  /** Client services instance (from createClientServices) */
  readonly services: ClientServices;
  /**
   * Behavior environment with per-kind capability handlers. Optional: without
   * one, the static handlers from `@botanarede/sdk/behaviors` are used, so a
   * declared behaviour does its job in a static site. A host injects its own
   * environment here to override or extend them.
   */
  readonly environment?: BehaviorEnvironment;
  /** Child elements */
  readonly children: ReactNode;
}

// ---------------------------------------------------------------------------
// Provider Component
// ---------------------------------------------------------------------------

/**
 * CmsProvider — wraps a React tree with CMS context.
 *
 * Behavior dispatch is upgraded from void to typed BehaviorDispatchResult
 * by delegating to the root dispatchBehavior function.
 *
 * The context value is memoized by reference identity of its inputs.
 */
export function CmsProvider({ tenant, services, environment: hostEnvironment, children }: CmsProviderProps): ReactNode {
  const staticEnvironment = useStaticBehaviorEnvironment();
  const environment = hostEnvironment ?? staticEnvironment;
  const dispatch = useMemo(
    () =>
      (payload: BehaviorPayload): Promise<BehaviorDispatchResult> =>
        dispatchBehavior(payload, environment),
    [environment],
  );

  const value: CmsContextValue = useMemo(
    () => Object.freeze({ tenant, services, dispatch, environment }),
    [tenant, services, dispatch, environment],
  );

  return createElement(CmsContext.Provider, { value }, children);
}
