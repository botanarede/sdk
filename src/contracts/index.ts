/**
 * Contracts entry point — @botanarede/sdk/contracts
 *
 * The API contracts a site, the browser runtime, the CLI or a third-party
 * client consumes: data ports, the principal type, tenancy roles and the
 * render, manifest, published-data and host-adapter contracts. Platform-only
 * contracts and every implementation live in the private platform.
 *
 * Leaf rule: this module imports only `zod`, `src/schema` and itself. No I/O,
 * no `fetch`, no `node:` built-in, no environment read, no provider import.
 */
export * from "./ports/index.js";
export * from "./principal-type.js";
export * from "./tenancy/membership.js";
export * from "./render/index.js";
export type { ApiHeaderNames } from "./api-headers.js";
