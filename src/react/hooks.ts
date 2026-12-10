/**
 * React hooks for the CMS SDK.
 *
 * Provides typed access to tenant configuration, behavior dispatch,
 * and data binding with loading/error states.
 *
 * Architecture: the React entry imports root only; typed dispatch;
 * Port-based services.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import type { DataBinding } from "../schema/index.js";
import type {
  BehaviorPayload,
  BehaviorDispatchResult,
} from "../behaviors/index.js";
import type { TenantConfiguration } from "../schema/index.js";
import type { ClientServices } from "../client/client-services.js";
import type { BehaviorEnvironment } from "../behaviors/index.js";
import type { DocumentResult, CollectionResult } from "../contracts/ports/index.js";
import { useCmsContext } from "./cms-context.js";

// ---------------------------------------------------------------------------
// useTenant
// ---------------------------------------------------------------------------

/**
 * Access the current tenant configuration from context.
 * @throws Error if used outside CmsProvider
 */
export function useTenant(): TenantConfiguration {
  return useCmsContext().tenant;
}

// ---------------------------------------------------------------------------
// useServices
// ---------------------------------------------------------------------------

/**
 * Access the client services instance from context.
 * @throws Error if used outside CmsProvider
 */
export function useServices(): ClientServices {
  return useCmsContext().services;
}

// ---------------------------------------------------------------------------
// useBehavior
// ---------------------------------------------------------------------------

/**
 * Access the typed behavior dispatch function.
 * Returns a stable function reference that dispatches behavior payloads
 * and returns typed BehaviorDispatchResult (never throws).
 *
 * @throws Error if used outside CmsProvider
 */
export function useBehavior(): (
  payload: BehaviorPayload,
) => Promise<BehaviorDispatchResult> {
  return useCmsContext().dispatch;
}

/**
 * Access the raw behavior environment for advanced use cases.
 * @throws Error if used outside CmsProvider
 */
export function useBehaviorEnvironment(): BehaviorEnvironment {
  return useCmsContext().environment;
}

// ---------------------------------------------------------------------------
// useBinding — Async State Hook
// ---------------------------------------------------------------------------

/**
 * Async state for data binding resolution.
 */
export interface BindingState<T = DocumentResult | CollectionResult> {
  /** Whether the binding is currently loading */
  readonly loading: boolean;
  /** Resolved data (null when loading or on error) */
  readonly data: T | null;
  /** Error object when binding resolution failed */
  readonly error: Error | null;
  /** Whether the binding resolved to empty (null document or empty collection) */
  readonly empty: boolean;
}

/**
 * Resolve a data binding through client services with React async state.
 *
 * Returns loading, data, error, and empty states.
 * Re-fetches when the binding reference changes (by JSON serialization).
 *
 * @param binding - DataBinding configuration (or null to skip)
 * @throws Error if used outside CmsProvider
 */
export function useBinding(
  binding: DataBinding | null,
): BindingState {
  const { services } = useCmsContext();

  // Serialize binding for dependency comparison
  const bindingKey = binding !== null ? JSON.stringify(binding) : null;
  const bindingRef = useRef(binding);
  bindingRef.current = binding;

  const [activeKey, setActiveKey] = useState<string | null>(bindingKey);
  const [state, setState] = useState<BindingState>({
    loading: binding !== null,
    data: null,
    error: null,
    empty: binding === null,
  });

  // Immediately reset to loading state when bindingKey changes (avoid stale data)
  if (bindingKey !== activeKey) {
    setActiveKey(bindingKey);
    if (bindingKey === null) {
      setState({ loading: false, data: null, error: null, empty: true });
    } else {
      setState({ loading: true, data: null, error: null, empty: false });
    }
  }

  useEffect(() => {
    if (bindingKey === null) {
      setState({ loading: false, data: null, error: null, empty: true });
      return;
    }

    let cancelled = false;
    setState({ loading: true, data: null, error: null, empty: false });

    services
      .resolveBinding(bindingRef.current!)
      .then((result) => {
        if (cancelled) return;
        const isEmpty =
          result === null ||
          (Array.isArray(result) && result.length === 0);
        setState({ loading: false, data: result, error: null, empty: isEmpty });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          loading: false,
          data: null,
          error: err instanceof Error ? err : new Error(String(err)),
          empty: false,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [bindingKey, services]);

  return state;
}

// ---------------------------------------------------------------------------
// useWriteDocument — Mutation Hook
// ---------------------------------------------------------------------------

/**
 * Mutation state for document write operations.
 */
export interface MutationState {
  /** Whether a mutation is currently in flight */
  readonly isPending: boolean;
  /** Whether the last mutation succeeded */
  readonly isSuccess: boolean;
  /** Whether the last mutation failed */
  readonly isError: boolean;
  /** Error from the last failed mutation (null otherwise) */
  readonly error: Error | null;
}

/**
 * Return type of the useWriteDocument hook.
 */
export interface UseWriteDocumentResult extends MutationState {
  /** Trigger a document write. Transitions through pending/success/error. */
  mutate(data: Record<string, unknown>): Promise<void>;
  /** Reset mutation state to idle. */
  reset(): void;
}

/**
 * Mutation hook for writing a document through client services.
 *
 * Wraps services.writeDocument with predictable pending/success/error state.
 * Preserves BindingResolutionError when thrown by the port.
 *
 * @param documentPath - The document path to write to
 * @throws Error if used outside CmsProvider
 */
export function useWriteDocument(documentPath: string): UseWriteDocumentResult {
  const { services } = useCmsContext();

  const [state, setState] = useState<MutationState>({
    isPending: false,
    isSuccess: false,
    isError: false,
    error: null,
  });

  const pathRef = useRef(documentPath);
  pathRef.current = documentPath;

  const mutate = useCallback(
    async (data: Record<string, unknown>): Promise<void> => {
      setState({ isPending: true, isSuccess: false, isError: false, error: null });
      try {
        await services.writeDocument(pathRef.current, data);
        setState({ isPending: false, isSuccess: true, isError: false, error: null });
      } catch (err: unknown) {
        const error = err instanceof Error ? err : new Error(String(err));
        setState({ isPending: false, isSuccess: false, isError: true, error });
      }
    },
    [services],
  );

  const reset = useCallback(() => {
    setState({ isPending: false, isSuccess: false, isError: false, error: null });
  }, []);

  return { ...state, mutate, reset };
}
