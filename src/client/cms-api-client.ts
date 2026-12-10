/**
 * CmsApiClient — a small typed client for the CMS API routes a public site
 * uses: public table reads, declared-form definitions, slot availability
 * and submissions. Framework-independent; `fetch` and the
 * attestation token source are injected, so the same client runs in a
 * browser, on a server, or against a fake in tests.
 *
 * Architecture: injected transport; plain code, no dependency.
 */
import type { ApiHeaderNames } from "../contracts/api-headers.js";

/** A declared form as the API describes it to a renderer (GET /api/forms/:name). */
export interface FormDefinition {
  readonly name: string;
  readonly description: string;
  readonly input: {
    readonly type: "object";
    readonly properties: Readonly<Record<string, Record<string, unknown> & { fieldType: string; label: string }>>;
    readonly required: readonly string[];
  };
  readonly requiresConfirmation: boolean;
  readonly booking?: {
    readonly dateField: string;
    readonly slotField: string;
    readonly weekdays: readonly number[];
    readonly slots: readonly string[];
    readonly blockedDates: readonly string[];
  };
  readonly options: Readonly<Record<string, readonly { value: string; label: string }[]>>;
}

export interface SlotAvailabilityResponse {
  readonly date: string;
  readonly slots: readonly { slot: string; remaining: number }[];
  readonly reason?: string;
}

export type SubmitResult =
  | { readonly kind: "submitted"; readonly id: string }
  | { readonly kind: "invalid"; readonly errors: readonly { field: string; message: string }[] }
  | { readonly kind: "failed"; readonly status: number; readonly message: string };

export interface ItemsQuery {
  readonly where?: { field: string; op: string; value: unknown };
  readonly orderBy?: { field: string; direction?: "asc" | "desc" };
  readonly limit?: number;
}

export interface CmsApiClientConfig {
  /** API origin, e.g. `https://site.example.test`. Without `tenantHost` the host selects the tenant. */
  readonly baseUrl: string;
  /** The API's header names (required, no default): the API defines them, the SDK names none. */
  readonly headerNames: ApiHeaderNames;
  /** Client-attestation token source (the attestation provider in production), sent in `headerNames.attestation`. */
  readonly attestation: (request: { readonly kind: "read" | "write" }) => Promise<string>;
  readonly fetchFn?: typeof fetch;
  /**
   * The tenant host sent in `headerNames.tenantHost`, the only tenant selector behind a shared host. It scopes public
   * data and grants no access. Omitted or empty: no selector header is sent.
   */
  readonly tenantHost?: string;
}

export interface CmsApiClient {
  getItems(table: string, query?: ItemsQuery): Promise<Record<string, unknown>[]>;
  formDefinition(name: string): Promise<FormDefinition>;
  availability(name: string, date: string): Promise<SlotAvailabilityResponse>;
  submitForm(name: string, input: Record<string, unknown>): Promise<SubmitResult>;
}

export function createCmsApiClient(config: CmsApiClientConfig): CmsApiClient {
  const fetchFn = config.fetchFn ?? fetch;
  const base = config.baseUrl.replace(/\/$/, "");

  async function call(
    path: string,
    init: { method: "GET" | "POST"; body?: unknown; kind: "read" | "write" },
  ): Promise<Response> {
    const headers: Record<string, string> = {
      [config.headerNames.attestation]: await config.attestation({ kind: init.kind }),
    };
    if (config.tenantHost) headers[config.headerNames.tenantHost] = config.tenantHost;
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    return fetchFn(`${base}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  }

  async function json<T>(response: Response, what: string): Promise<T> {
    if (!response.ok) throw new Error(`${what} failed with status ${response.status}`);
    return (await response.json()) as T;
  }

  return {
    async getItems(table, query) {
      const response = await call("/api/tables/get-items", {
        method: "POST",
        body: { table, queryOptions: query },
        kind: "read",
      });
      return (await json<{ content: Record<string, unknown>[] }>(response, `Reading '${table}'`)).content;
    },
    async formDefinition(name) {
      return json<FormDefinition>(
        await call(`/api/forms/${encodeURIComponent(name)}`, { method: "GET", kind: "read" }),
        `Loading form '${name}'`,
      );
    },
    async availability(name, date) {
      const path = `/api/forms/${encodeURIComponent(name)}/availability?date=${encodeURIComponent(date)}`;
      return json<SlotAvailabilityResponse>(
        await call(path, { method: "GET", kind: "read" }),
        `Availability for '${name}'`,
      );
    },
    async submitForm(name, input) {
      const response = await call(`/api/forms/${encodeURIComponent(name)}/submit`, {
        method: "POST",
        body: { input },
        kind: "write",
      });
      const body = (await response.json().catch(() => ({}))) as {
        id?: string;
        errors?: { field: string; message: string }[];
        message?: string;
      };
      if (response.status === 201 && typeof body.id === "string") return { kind: "submitted", id: body.id };
      if (response.status === 400 && Array.isArray(body.errors)) return { kind: "invalid", errors: body.errors };
      return { kind: "failed", status: response.status, message: body.message ?? "The form could not be sent" };
    },
  };
}

// Pure date helper, kept in its own module so the render engine reaches it without the fetch client.
export { bookableDays } from "./bookable-days.js";
