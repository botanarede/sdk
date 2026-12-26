/**
 * Behavior Dispatch — typed behavior vocabulary and never-throw dispatch.
 *
 * Implements a typed behavior vocabulary covering 8 kinds and a
 * never-throw typed behavior dispatch.
 *
 * Architecture: dispatch returns a discriminated BehaviorDispatchResult.
 * No behavior-level error ever escapes as a thrown exception.
 */
import { z } from "zod";
import type { BehaviorType } from "../registry/component-contract.js";

// ---------------------------------------------------------------------------
// Per-Kind Behavior Payloads
// ---------------------------------------------------------------------------

/** Navigate to an internal route */
export interface RouteNavigatePayload {
  readonly kind: "route-navigate";
  readonly path: string;
  /** Path prefix the site is served under (for example `/preview/`); the handler prefixes `path` with it exactly once. */
  readonly basePath?: string;
}

/** Navigate to a hash anchor on the current page */
export interface HashNavigatePayload {
  readonly kind: "hash-navigate";
  readonly hash: string;
}

/** Open an external URL */
export interface ExternalLinkPayload {
  readonly kind: "external-link";
  readonly url: string;
  readonly target?: string;
}

/** Open a dialog by identifier */
export interface DialogOpenPayload {
  readonly kind: "dialog-open";
  readonly dialogId: string;
  readonly data?: Record<string, unknown>;
}

/** Close a dialog by identifier (or the current one) */
export interface DialogClosePayload {
  readonly kind: "dialog-close";
  readonly dialogId?: string;
}

/** Sync a tab selection */
export interface TabSyncPayload {
  readonly kind: "tab-sync";
  readonly tabGroupId: string;
  readonly tabId: string;
}

/** Show a toast notification */
export interface ToastPayload {
  readonly kind: "toast";
  readonly message: string;
  readonly severity?: "info" | "success" | "warning" | "error";
  readonly duration?: number;
}

/** Enter fullscreen media view */
export interface FullscreenMediaPayload {
  readonly kind: "fullscreen-media";
  readonly mediaUrl: string;
  readonly mediaType?: "image" | "video";
  readonly alt?: string;
}

// ---------------------------------------------------------------------------
// Discriminated Union of All Behavior Payloads
// ---------------------------------------------------------------------------

/**
 * Union of all supported behavior payloads, discriminated by `kind`.
 * The `kind` field maps exactly to the 8 BehaviorType values.
 */
export type BehaviorPayload =
  | RouteNavigatePayload
  | HashNavigatePayload
  | ExternalLinkPayload
  | DialogOpenPayload
  | DialogClosePayload
  | TabSyncPayload
  | ToastPayload
  | FullscreenMediaPayload;

// ---------------------------------------------------------------------------
// Runtime Payload Schemas (Zod 4)
// ---------------------------------------------------------------------------

/** @internal Zod schema for route-navigate payload */
export const RouteNavigatePayloadSchema = z.object({
  kind: z.literal("route-navigate"),
  path: z.string(),
  basePath: z.string().optional(),
});

/** @internal Zod schema for hash-navigate payload */
export const HashNavigatePayloadSchema = z.object({
  kind: z.literal("hash-navigate"),
  hash: z.string(),
});

/** @internal Zod schema for external-link payload */
export const ExternalLinkPayloadSchema = z.object({
  kind: z.literal("external-link"),
  url: z.string(),
  target: z.string().optional(),
});

/** @internal Zod schema for dialog-open payload */
export const DialogOpenPayloadSchema = z.object({
  kind: z.literal("dialog-open"),
  dialogId: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
});

/** @internal Zod schema for dialog-close payload */
export const DialogClosePayloadSchema = z.object({
  kind: z.literal("dialog-close"),
  dialogId: z.string().optional(),
});

/** @internal Zod schema for tab-sync payload */
export const TabSyncPayloadSchema = z.object({
  kind: z.literal("tab-sync"),
  tabGroupId: z.string(),
  tabId: z.string(),
});

/** @internal Zod schema for toast payload */
export const ToastPayloadSchema = z.object({
  kind: z.literal("toast"),
  message: z.string(),
  severity: z.enum(["info", "success", "warning", "error"]).optional(),
  duration: z.number().optional(),
});

/** @internal Zod schema for fullscreen-media payload */
export const FullscreenMediaPayloadSchema = z.object({
  kind: z.literal("fullscreen-media"),
  mediaUrl: z.string(),
  mediaType: z.enum(["image", "video"]).optional(),
  alt: z.string().optional(),
});

/**
 * Map from behavior kind to its strict Zod runtime schema.
 * Used for complete payload validation before dispatch.
 *
 * The table holds exactly one schema per BehaviorType; the mapped Record type
 * makes the compiler reject a missing kind or a key that is not a kind.
 */
const PAYLOAD_SCHEMAS: Readonly<Record<BehaviorType, z.ZodType>> = {
  "route-navigate": RouteNavigatePayloadSchema,
  "hash-navigate": HashNavigatePayloadSchema,
  "external-link": ExternalLinkPayloadSchema,
  "dialog-open": DialogOpenPayloadSchema,
  "dialog-close": DialogClosePayloadSchema,
  "tab-sync": TabSyncPayloadSchema,
  toast: ToastPayloadSchema,
  "fullscreen-media": FullscreenMediaPayloadSchema,
};

// ---------------------------------------------------------------------------
// Behavior Dispatch Result (Discriminated Union)
// ---------------------------------------------------------------------------

/** Stable error context for failed dispatches */
export interface BehaviorDispatchErrorContext {
  /** The behavior kind that was being dispatched */
  readonly kind: BehaviorType | string;
  /** Stable error code identifying the failure category */
  readonly code: BehaviorDispatchErrorCode;
  /** Human-readable description — deterministic for identical dispatch arguments */
  readonly message: string;
  /** Original error cause when an environment handler throws (for debugging) */
  readonly cause?: unknown;
}

/**
 * Error codes for behavior dispatch failures.
 *
 * - INVALID_PAYLOAD: Structurally malformed payload (null, missing kind, wrong fields)
 * - UNSUPPORTED_KIND: Kind is a string but not one of the 8 recognized behavior types
 * - VALIDATION_FAILED: Kind is recognized but payload fields are malformed
 * - ENVIRONMENT_FAILURE: Handler threw or environment access failed
 */
export type BehaviorDispatchErrorCode =
  "INVALID_PAYLOAD" | "UNSUPPORTED_KIND" | "VALIDATION_FAILED" | "ENVIRONMENT_FAILURE";

/** Successful dispatch result */
export interface BehaviorDispatchSuccess {
  readonly ok: true;
  readonly kind: BehaviorType;
}

/** Failed dispatch result — never thrown, always returned */
export interface BehaviorDispatchFailure {
  readonly ok: false;
  readonly error: BehaviorDispatchErrorContext;
}

/**
 * Discriminated result of a behavior dispatch operation.
 * Dispatch NEVER throws for behavior-level outcomes.
 */
export type BehaviorDispatchResult = BehaviorDispatchSuccess | BehaviorDispatchFailure;

// ---------------------------------------------------------------------------
// Behavior Environment (Injected Capabilities)
// ---------------------------------------------------------------------------

/**
 * Per-kind capability handlers provided by the host environment.
 * Each handler may be sync or async. If a handler throws, dispatch
 * catches it and returns a failure result.
 *
 * A missing handler for a valid kind results in an UNSUPPORTED_KIND failure.
 */
export interface BehaviorEnvironment {
  readonly "route-navigate"?: (payload: RouteNavigatePayload) => void | Promise<void>;
  readonly "hash-navigate"?: (payload: HashNavigatePayload) => void | Promise<void>;
  readonly "external-link"?: (payload: ExternalLinkPayload) => void | Promise<void>;
  readonly "dialog-open"?: (payload: DialogOpenPayload) => void | Promise<void>;
  readonly "dialog-close"?: (payload: DialogClosePayload) => void | Promise<void>;
  readonly "tab-sync"?: (payload: TabSyncPayload) => void | Promise<void>;
  readonly toast?: (payload: ToastPayload) => void | Promise<void>;
  readonly "fullscreen-media"?: (payload: FullscreenMediaPayload) => void | Promise<void>;
}

/**
 * One behaviour handler: it receives the payload of its own kind and may be sync
 * or async. A handler that refuses a payload on its merits (a cross-origin path,
 * a `javascript:` URL) throws `InvalidBehaviorPayloadError`; dispatch turns that
 * into an `INVALID_PAYLOAD` result instead of an environment failure.
 */
export type BehaviorHandler = {
  [K in BehaviorType]: (payload: Extract<BehaviorPayload, { kind: K }>) => void | Promise<void>;
}[BehaviorType];

/** Thrown by a handler to refuse a payload; dispatch maps it to `INVALID_PAYLOAD`. */
export class InvalidBehaviorPayloadError extends Error {
  readonly code = "INVALID_PAYLOAD" as const;
  constructor(message: string) {
    super(message);
    this.name = "InvalidBehaviorPayloadError";
  }
}

/**
 * The kinds the static handlers (`@botanarede/sdk/behaviors`) implement. Every
 * kind a built-in contract declares is in this list; the remaining kinds
 * (`dialog-open`, `dialog-close`, `fullscreen-media`) have no static handler and
 * a host that declares one supplies its own. Kept here, in the root graph, so
 * validation can warn about a missing handler without importing the handlers.
 */
export const STATIC_BEHAVIOR_KINDS = [
  "route-navigate",
  "hash-navigate",
  "external-link",
  "tab-sync",
  "toast",
] as const satisfies readonly BehaviorType[];

/** Document event the `tab-sync` handler emits, with detail `{ tabGroupId, tabId }`. */
export const TAB_SYNC_EVENT = "cms:tab-sync";

/** Document event the `toast` handler emits, with detail `{ message, severity, duration }`. */
export const TOAST_EVENT = "cms:toast";

// The control range is the intended match: control characters are refused in a path.
// eslint-disable-next-line no-control-regex
const CONTROL_OR_SPACE = /[\s\u0000-\u001f\u007f]/;

/** A same-origin root-relative path: `/about`, never `//host`, a scheme or a backslash. */
export function isSameOriginPath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") && !CONTROL_OR_SPACE.test(path);
}

/**
 * Prefix a root-relative path with the base path exactly once. The base path is
 * normalised to `/` or `/sub/`; anything that is not a plain path prefix is
 * refused with `InvalidBehaviorPayloadError`.
 */
export function prefixBasePath(basePath: string | undefined, path: string): string {
  let base = "/";
  if (basePath !== undefined && basePath !== "" && basePath !== "/") {
    if (!isSameOriginPath(basePath) || basePath.includes("?") || basePath.includes("#") || basePath.includes("..")) {
      throw new InvalidBehaviorPayloadError(`Invalid basePath: '${basePath}'.`);
    }
    base = `${basePath.replace(/\/+$/, "")}/`;
  }
  if (base === "/" || path === base.slice(0, -1) || path.startsWith(base)) return path;
  return base + path.slice(1);
}

// ---------------------------------------------------------------------------
// Valid Behavior Kinds (derived from the payload table)
// ---------------------------------------------------------------------------

const VALID_BEHAVIOR_KINDS: ReadonlySet<string> = new Set<string>(Object.keys(PAYLOAD_SCHEMAS));

// ---------------------------------------------------------------------------
// Dispatch Function
// ---------------------------------------------------------------------------

/**
 * Dispatch a typed behavior payload through the injected environment.
 *
 * Contract:
 * - Returns a typed BehaviorDispatchResult — never throws.
 * - Validates the payload has a recognized `kind` (own-property).
 * - Validates the complete payload structure with Zod runtime schemas.
 * - Routes to the matching environment capability (own-property lookup).
 * - Deep-copies payload before passing to handler (caller isolation).
 * - Wraps environment handler errors as failure results with deterministic context.
 *
 * @param payload - The typed behavior payload to dispatch.
 * @param environment - Injected capability handlers.
 * @returns A discriminated success/failure result (always resolves, never rejects).
 */
export async function dispatchBehavior(
  payload: BehaviorPayload,
  environment: BehaviorEnvironment,
): Promise<BehaviorDispatchResult> {
  try {
    // --- Step 1: Basic structural validation ---
    if (payload == null || typeof payload !== "object") {
      return {
        ok: false,
        error: {
          kind: "unknown",
          code: "INVALID_PAYLOAD",
          message: "Behavior payload is null, not an object, or missing 'kind' field.",
        },
      };
    }

    // Reject inherited prototype properties — kind must be own-property
    if (!Object.hasOwn(payload, "kind") || typeof (payload as { kind?: unknown }).kind !== "string") {
      return {
        ok: false,
        error: {
          kind: "unknown",
          code: "INVALID_PAYLOAD",
          message: "Behavior payload is null, not an object, or missing 'kind' field.",
        },
      };
    }

    const kind = (payload as { kind: string }).kind;

    // --- Step 2: Check if kind is a valid behavior type ---
    // Distinct UNSUPPORTED_KIND for unrecognized kinds
    if (!VALID_BEHAVIOR_KINDS.has(kind)) {
      return {
        ok: false,
        error: {
          kind,
          code: "UNSUPPORTED_KIND",
          message: `Unknown behavior kind: '${kind}'.`,
        },
      };
    }

    // --- Step 3: Full payload validation with Zod schema ---
    const schema = PAYLOAD_SCHEMAS[kind as BehaviorType];
    const parseResult = schema.safeParse(payload);
    if (!parseResult.success) {
      return {
        ok: false,
        error: {
          kind,
          code: "VALIDATION_FAILED",
          message: `Payload validation failed for behavior kind: '${kind}'.`,
        },
      };
    }

    // --- Step 4: Environment capability lookup (own-property only) ---
    if (!Object.hasOwn(environment, kind)) {
      return {
        ok: false,
        error: {
          kind,
          code: "UNSUPPORTED_KIND",
          message: `No environment capability registered for behavior kind: '${kind}'.`,
        },
      };
    }

    let handler: unknown;
    try {
      // Environment property access can throw (getter traps)
      handler = (environment as Record<string, unknown>)[kind];
    } catch {
      return {
        ok: false,
        error: {
          kind,
          code: "ENVIRONMENT_FAILURE",
          message: `Environment handler for '${kind}' failed.`,
        },
      };
    }

    if (typeof handler !== "function") {
      return {
        ok: false,
        error: {
          kind,
          code: "UNSUPPORTED_KIND",
          message: `No environment capability registered for behavior kind: '${kind}'.`,
        },
      };
    }

    // --- Step 5: Deep-copy payload before passing to handler ---
    const payloadCopy = structuredClone(payload);

    // --- Step 6: Invoke the handler, catching any thrown errors ---
    try {
      await (handler as (p: BehaviorPayload) => void | Promise<void>)(payloadCopy);
    } catch (cause: unknown) {
      if (cause instanceof InvalidBehaviorPayloadError) {
        return { ok: false, error: { kind, code: "INVALID_PAYLOAD", message: cause.message } };
      }
      throw cause;
    }
    return {
      ok: true,
      kind: kind as BehaviorType,
    };
  } catch (cause: unknown) {
    // Entire dispatch path is exception-safe
    // Stable error context independent of cause text
    let kind = "unknown";
    try {
      if (
        payload != null &&
        typeof payload === "object" &&
        Object.hasOwn(payload, "kind") &&
        typeof (payload as { kind?: unknown }).kind === "string"
      ) {
        kind = (payload as { kind: string }).kind;
      }
    } catch {
      // Even extracting kind can throw — keep "unknown"
    }

    return {
      ok: false,
      error: {
        kind,
        code: "ENVIRONMENT_FAILURE",
        message: `Environment handler for '${kind}' failed.`,
        cause,
      },
    };
  }
}
