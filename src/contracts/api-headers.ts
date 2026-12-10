/**
 * Names of the HTTP headers a client sends to the API behind `/api/`. The API that a site talks to defines them;
 * the SDK names none. They say where a value goes and are not a security control: the server verifies every value.
 */
export interface ApiHeaderNames {
  /** Header that carries the client-attestation token. */
  readonly attestation: string;
  /** Header that carries the tenant selector. */
  readonly tenantHost: string;
}
