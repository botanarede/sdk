/**
 * ClientServices — framework-independent service layer over SDK Ports.
 *
 * Bundles Port-based operations into a typed interface that React providers,
 * server handlers, or any consumer can use without importing provider SDKs.
 *
 * Architecture: inward dependencies, Port-based services,
 * optional dependency isolation, local testability.
 *
 * Error construction is fully delegated to binding-service.ts.
 */
import type { DataBinding } from "../schema/index.js";
import type { DatabasePort, DocumentResult, CollectionResult } from "../contracts/ports/index.js";
import type { ContentPort, ContentResult } from "../contracts/ports/index.js";
import {
  resolveBinding,
  resolveContent,
  requireContentPort,
  resolveWriteDocument,
  type ResolveBindingOptions,
} from "./binding-service.js";

// ---------------------------------------------------------------------------
// Client Services Interface
// ---------------------------------------------------------------------------

/**
 * Framework-independent client services that consume only SDK Ports.
 *
 * All operations are async and return typed results.
 * Provider errors are wrapped as BindingResolutionError by the binding service.
 * Contractual absence (not-found) returns null.
 */
export interface ClientServices {
  /**
   * Resolve a configured data binding to its data.
   * Routes to the appropriate Port based on binding type.
   *
   * @throws BindingResolutionError on provider failure
   */
  resolveBinding(
    binding: DataBinding,
    options?: ResolveBindingOptions,
  ): Promise<DocumentResult | CollectionResult>;

  /**
   * Load content through the Content Port.
   *
   * @throws BindingResolutionError on provider failure
   */
  loadContent(
    path: string,
    options?: ResolveBindingOptions,
  ): Promise<ContentResult | null>;

  /**
   * Write a document through the Database Port.
   *
   * @throws BindingResolutionError on provider failure
   */
  writeDocument(
    path: string,
    data: Record<string, unknown>,
    options?: ResolveBindingOptions,
  ): Promise<void>;
}

// ---------------------------------------------------------------------------
// Client Services Configuration
// ---------------------------------------------------------------------------

/**
 * Configuration for creating client services.
 * At least one Port must be provided for the service to be useful.
 */
export interface ClientServicesConfig {
  /** Database Port implementation (optional — required for document/collection bindings) */
  readonly database?: DatabasePort;
  /** Content Port implementation (optional — required for content loading) */
  readonly content?: ContentPort;
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/**
 * Create a ClientServices instance with injected Port implementations.
 *
 * The returned object is frozen and contains no React or provider imports.
 * All operations delegate exclusively to the injected Ports via binding-service.
 *
 * @param config - Port implementations to inject
 * @returns A frozen ClientServices instance
 */
export function createClientServices(config: ClientServicesConfig): ClientServices {
  const { database, content } = config;

  const services: ClientServices = {
    async resolveBinding(
      binding: DataBinding,
      options?: ResolveBindingOptions,
    ): Promise<DocumentResult | CollectionResult> {
      const result = await resolveBinding(binding, { database, content }, options);
      return result as DocumentResult | CollectionResult;
    },

    async loadContent(
      path: string,
      options?: ResolveBindingOptions,
    ): Promise<ContentResult | null> {
      // Delegate port validation to binding-service (sole error constructor)
      const validatedPort = requireContentPort(content, path, options);
      return resolveContent(path, validatedPort, options);
    },

    async writeDocument(
      path: string,
      data: Record<string, unknown>,
      options?: ResolveBindingOptions,
    ): Promise<void> {
      // Delegate entirely to binding-service (sole error constructor + deep-copy)
      await resolveWriteDocument(path, data, database, options);
    },
  };

  return Object.freeze(services);
}
