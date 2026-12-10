# Changelog

All notable changes to `@botanarede/sdk` are listed here. While the package is `0.x`, a breaking change bumps the
minor version and is listed under a "Breaking" line; an additive change or a fix bumps the patch version.

## 0.1.0

First version.

- Root entry: schemas and validation, manifest, registry, resolution, behaviours, tokens and DTO projections.
- `/contracts`: API contracts only (ports, endpoint shapes, roles, error codes).
- `/react`, `/components`, `/theme`: provider and hooks, props-driven presentation blocks, design tokens and presets.
- `/operations`: local build/preview and Node adapters.
- `/render`, `/render/engine`, `/render/engine-assets`: the render engine and its browser runtime bundle.
- `botanarede` CLI with `init`, `build`, `dev` and `stop`.
- `/render`: `RenderInput` takes the CSP origins (`cspOrigins`), the tag manager loader URL (`tagLoader`) and the API
  header names (`apiHeaders`, written into each page payload) from the caller; the engine names no provider origin and
  no API header. A page without `apiHeaders` makes no API call.

Breaking, against the platform's earlier in-repository copy of these sources:

- `/contracts` no longer exports the platform-only contracts: server and handler shapes, auth shapes with `UserRole`
  and `USER_ROLES`, `UserAdminError`, `endpointUrlProblem`, the hosting-domains, identity-config, reCAPTCHA-key and
  browser-key provider ports, and the platform release, data-release and preview contracts (with
  `PREVIEW_CHANNEL_ID`). They live in the private platform.
- `CmsApiClientConfig.headerNames` (`ApiHeaderNames`: `attestation`, `tenantHost`) is required and has no default;
  the client sends no header name of its own.
- `gtmBootstrap(gtmId, load)` becomes `gtmBootstrap(gtmId, loaderUrl?)`: no loader URL, no container script.
