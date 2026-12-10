/**
 * Binding Service — resolves DataBinding configurations through Ports.
 *
 * This is the sole constructor of BindingResolutionError.
 * Native provider failures cross the Port boundary unmodified and
 * are wrapped here with stable code and binding context.
 *
 * Architecture: framework-independent services consume only Ports.
 * Contractual absence remains `null`.
 */
import type { DataBinding } from "../schema/index.js";
import type {
  DatabasePort,
  DocumentResult,
  CollectionResult,
  CollectionQuery,
} from "../contracts/ports/index.js";
import type { ContentPort, ContentResult } from "../contracts/ports/index.js";
import {
  BindingResolutionError,
  type BindingContext,
} from "./binding-resolution-error.js";

// ---------------------------------------------------------------------------
// Binding Resolution Result Types
// ---------------------------------------------------------------------------

/**
 * Result of resolving a document binding.
 * `null` means the document does not exist (contractual absence — not an error).
 */
export type DocumentBindingResult = DocumentResult;

/**
 * Result of resolving a collection binding.
 */
export type CollectionBindingResult = CollectionResult;

/**
 * Result of resolving a content binding.
 * `null` means the content does not exist (contractual absence — not an error).
 */
export type ContentBindingResult = ContentResult | null;

/**
 * Union of all binding resolution results.
 */
export type BindingResult =
  | DocumentBindingResult
  | CollectionBindingResult
  | ContentBindingResult;

// ---------------------------------------------------------------------------
// Binding Service Options
// ---------------------------------------------------------------------------

/**
 * Options for binding resolution.
 */
export interface ResolveBindingOptions {
  /** Optional section identifier for diagnostic context */
  readonly sectionId?: string;
}

// ---------------------------------------------------------------------------
// Binding Service
// ---------------------------------------------------------------------------

/**
 * Resolve a DataBinding configuration through the appropriate Port.
 *
 * - "document" bindings invoke DatabasePort.getDocument
 * - "collection" bindings invoke DatabasePort.queryCollection
 * - Content bindings invoke ContentPort.loadContent
 *
 * Contractual absence (document/content not found) returns `null` without error.
 * Provider failures are wrapped in BindingResolutionError with the native error as cause.
 *
 * @param binding - The DataBinding configuration from a section
 * @param ports - Injected Port implementations
 * @param options - Optional context for diagnostics
 * @returns The resolved data from the Port
 * @throws BindingResolutionError when a Port operation fails
 */
export async function resolveBinding(
  binding: DataBinding,
  ports: { database?: DatabasePort; content?: ContentPort },
  options: ResolveBindingOptions = {},
): Promise<BindingResult> {
  const { sectionId } = options;

  switch (binding.type) {
    case "document": {
      const context: BindingContext = {
        type: "document",
        path: binding.path,
        sectionId,
      };

      if (!ports.database) {
        throw new BindingResolutionError(
          "DOCUMENT_LOAD_FAILED",
          context,
          new Error("No DatabasePort provided"),
        );
      }

      try {
        return await ports.database.getDocument(binding.path);
      } catch (cause: unknown) {
        throw new BindingResolutionError("DOCUMENT_LOAD_FAILED", context, cause);
      }
    }

    case "collection": {
      const context: BindingContext = {
        type: "collection",
        path: binding.path,
        sectionId,
      };

      if (!ports.database) {
        throw new BindingResolutionError(
          "COLLECTION_QUERY_FAILED",
          context,
          new Error("No DatabasePort provided"),
        );
      }

      // Deep-copy query values to prevent mutation of caller-owned inputs
      const query: CollectionQuery | undefined = binding.query
        ? {
            limit: binding.query.limit,
            orderBy: binding.query.orderBy,
            orderDirection: binding.query.orderDirection,
            where: binding.query.where?.map((w) => ({
              field: w.field,
              op: w.op,
              value: structuredClone(w.value),
            })),
          }
        : undefined;

      try {
        return await ports.database.queryCollection(binding.path, query);
      } catch (cause: unknown) {
        throw new BindingResolutionError(
          "COLLECTION_QUERY_FAILED",
          context,
          cause,
        );
      }
    }

    default: {
      // Exhaustiveness: DataBinding.type is "document" | "collection"
      // but the SDK architecture also references "content" bindings.
      // If a binding type is not handled, throw an explicit error.
      const context: BindingContext = {
        type: (binding as { type: string }).type,
        path: binding.path,
        sectionId,
      };
      throw new BindingResolutionError(
        "INVALID_BINDING_TYPE",
        context,
        new Error(`Unsupported binding type: "${(binding as { type: string }).type}"`),
      );
    }
  }
}

/**
 * Resolve content through the ContentPort.
 *
 * This is a separate function because the DataBinding schema currently
 * only models "document" and "collection" types, but the architecture
 * declares a Content Port for rendered content (e.g. markdown).
 *
 * Contractual absence returns `null` without error.
 * Provider failures are wrapped in BindingResolutionError.
 *
 * @param path - Content path to load
 * @param contentPort - Injected ContentPort implementation
 * @param options - Optional context for diagnostics
 * @returns The content result or null
 * @throws BindingResolutionError when the Port operation fails
 */
export async function resolveContent(
  path: string,
  contentPort: ContentPort,
  options: ResolveBindingOptions = {},
): Promise<ContentBindingResult> {
  const { sectionId } = options;
  const context: BindingContext = {
    type: "content",
    path,
    sectionId,
  };

  try {
    return await contentPort.loadContent(path);
  } catch (cause: unknown) {
    throw new BindingResolutionError("CONTENT_LOAD_FAILED", context, cause);
  }
}

// ---------------------------------------------------------------------------
// Content Port Guard
// ---------------------------------------------------------------------------

/**
 * Guard that validates a ContentPort is available, throwing
 * BindingResolutionError if absent.
 *
 * The binding service is the sole constructor of BindingResolutionError.
 *
 * @param contentPort - The ContentPort or undefined
 * @param path - Content path for diagnostic context
 * @param options - Optional context for diagnostics
 * @returns The validated ContentPort
 * @throws BindingResolutionError when no ContentPort is provided
 */
export function requireContentPort(
  contentPort: ContentPort | undefined,
  path: string,
  options: ResolveBindingOptions = {},
): ContentPort {
  if (!contentPort) {
    throw new BindingResolutionError(
      "CONTENT_LOAD_FAILED",
      { type: "content", path, sectionId: options.sectionId },
      new Error("No ContentPort provided"),
    );
  }
  return contentPort;
}

// ---------------------------------------------------------------------------
// Write Document Resolution
// ---------------------------------------------------------------------------

/**
 * Write a document through the Database Port with error wrapping.
 *
 * Deep-copies the data before passing to the adapter to prevent mutation
 * of caller-owned values.
 *
 * The binding service is the sole constructor of BindingResolutionError.
 *
 * @param path - Document path
 * @param data - Document data to write (deep-copied before adapter invocation)
 * @param databasePort - The DatabasePort or undefined
 * @param options - Optional context for diagnostics
 * @throws BindingResolutionError when no DatabasePort is provided or write fails
 */
export async function resolveWriteDocument(
  path: string,
  data: Record<string, unknown>,
  databasePort: DatabasePort | undefined,
  options: ResolveBindingOptions = {},
): Promise<void> {
  const context: BindingContext = {
    type: "document",
    path,
    sectionId: options.sectionId,
  };

  if (!databasePort) {
    throw new BindingResolutionError(
      "WRITE_FAILED",
      context,
      new Error("No DatabasePort provided"),
    );
  }

  // Deep-copy caller-owned data before passing to adapter
  const dataCopy = structuredClone(data);

  try {
    await databasePort.writeDocument(path, dataCopy);
  } catch (cause: unknown) {
    throw new BindingResolutionError("WRITE_FAILED", context, cause);
  }
}
