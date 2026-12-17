# ADR 0001: Deploy Subpath API Rule Narrowing

**Date:** 2026-12-16

**Status:** Proposed

## Context

The SDK API rule, documented in four places, states that for anything API-related the package holds contracts only:

1. **README.md** "API rule": "API implementations (handlers, HTTP wiring, authentication, tenant resolution, rate limits,
   secrets, data, mail or host adapters) are never part of this package."
2. **AGENTS.md** "API rule (absolute)": Same wording, adding that `pnpm verify` enforces this.
3. **src/contracts/render/host-adapter.ts**: "host writers and publishers implement them outside the SDK."
4. **scripts/verify-package.mjs**: "API implementations (`dist/server`, `dist/firebase`, host deploy) never ship."

This rule exists to keep the SDK tenant-agnostic and to ensure that platform-specific logic, credentials, and
implementations remain in private repositories. The rule has served the project well.

However, there is a valid use case the current rule does not accommodate: **self-host static deploy**. Users who run
`botanarede build` receive a complete static release (`out/` with `cms-release.json`), but have no SDK support to deploy
it. The README says "Upload `out/` with your static host's own tool", leaving users to translate the manifest's headers,
redirects, and proxy rules themselves.

A `./deploy` subpath with **contracts only** (types, interfaces, error codes) would close this gap, without touching the platform's own release
path.

## Decision

The SDK API rule is narrowed, not removed, as follows:

**Self-host static deploy contracts and pure generators that are never used by the managed platform, under `./deploy` only, are allowed in the SDK. Everything else in the API rule stands.**

Specifically:

- Handlers, HTTP wiring, authentication, tenant resolution, rate limits, secrets, data, mail, and the managed platform's host
  adapters **remain forbidden** in the SDK.
- The `./deploy` subpath may contain:
  - Types (`DeployAdapter`, `DeployPlan`, `DeployResult`, `DeployCapabilities`, `HostTarget`)
  - Interfaces for deploy adapters (pure contracts, no implementation)
  - Two `as const` arrays: `DEPLOY_TARGETS` and `DEPLOY_ERROR_CODES`
  - **Pure generator functions** — take a parsed `ReleaseManifest` value (not the `cms-release.json` file), perform no I/O, no process spawn, no environment reads:
    - `generateHeadersFile` — produces the text content of a Netlify/Cloudflare `_headers` file from a parsed `ReleaseManifest` value
    - `generateRedirectsFile` — produces the text content of a Netlify/Cloudflare `_redirects` file from a parsed `ReleaseManifest` value
    - `generateGitHubPagesArtifact` — produces the GitHub Actions workflow text and the artifact directory layout for GitHub Pages from a parsed `ReleaseManifest` value
    - `computeDeployPlan` — computes a `DeployPlan` (target, files to write, artifact layout) from a parsed `ReleaseManifest` value and a `HostTarget`
  - A GitHub Pages adapter that only returns a plan and generated text stays pure; only spawn-based adapters (Cloudflare, Netlify) need the separate amendment
- Adapters that drive host CLIs (Cloudflare `wrangler`, Netlify `netlify-cli`, GitHub Pages via Actions artifacts) are a later story.
- **The `./deploy` subpath is never imported by the managed platform.**
- **The CLI command `botanarede deploy` is NOT in the first release; the library subpath comes first.**
- **`node:child_process` is FORBIDDEN in `dist/deploy`. Spawn is allowed only in a later story, after an owner decision and its own ADR amendment.**
- **No network I/O, no filesystem writes, no environment reads, no new runtime dependency, and SDK code never reads credentials in `dist/deploy`.**

## Gate Enforcement

The boundary is enforced by machine, not by review:

- **verify-boundaries.mjs**: `deploy` may import only `contracts`; no other entry may import `deploy`. Deploy is a leaf with the same restrictions as contracts: no `fetch`, no `node:` built-ins, no environment reads.
- **verify-package.mjs**:
  - `node:child_process` is allowed in `dist/operations` and `dist/cli` only. It is FORBIDDEN in `dist/deploy`.
  - `process.env` reads remain forbidden in `dist/deploy` (execution and credentials are defined by a later amendment).
  - `PACK_ALLOW_LIST` accepts only the exact `dist/deploy` files, not a wildcard.

### Package allow-list for `dist/deploy`

Generators ship inside the existing `dist/deploy` bundle (the single entry `dist/deploy/index.mjs` and its types). The allow-list line on `main` remains unchanged:

```
/^dist\/deploy\/index\.(?:mjs|d\.ts)$/
```

No new `dist/deploy` files are added. No new tsdown entry is added. The explicit allow-list stays as it is on `main`; no generate-* or compute-* file lines are added.

## Consequences

- Users gain SDK support for deploying to GitHub Pages, Cloudflare Pages, and Netlify without writing their own config
  translators (in a later story).
- The SDK adds no runtime dependency for deploy; host CLIs are the user's own pinned dependencies.
- The managed platform boundary is preserved: `deploy` is a leaf subpath that nothing else imports.
- This story stays minimal; no wording updates to README, AGENTS.md, or other files are made in this story.

## References

- Host options were compared in an internal study; this ADR records only the decision.
- SDK README.md "API rule"
- SDK AGENTS.md "API rule (absolute)"
