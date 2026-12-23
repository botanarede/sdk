/** One request the host performs for an adapter. The adapter only ever names a path, never a host. */
export interface ConnectorFetchInit {
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

/**
 * What the host's fetch answers. It never throws: every transport failure is a `kind`.
 * `ok` carries a parsed JSON body; `invalid` is an answer whose body is not JSON.
 */
export type ConnectorFetchResult =
  | { readonly kind: "ok"; readonly status: number; readonly body: unknown }
  | { readonly kind: "invalid"; readonly status: number }
  | { readonly kind: "redirect" | "timeout" | "too_large" | "network" };

/** The only network access an adapter has: a path relative to the host-bound base, answered with a typed result. */
export type ConnectorFetch = (path: string, init?: ConnectorFetchInit) => Promise<ConnectorFetchResult>;

/**
 * Everything the host injects into one adapter call: its validated settings, the opened credentials and the
 * bound fetch. An adapter reads no environment and keeps no state beyond the call.
 */
export interface ConnectorContext<
  S extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
> {
  readonly settings: S;
  readonly credentials: C;
  readonly fetch: ConnectorFetch;
}
