# Deploy Pure Generators

Status: Draft

## Story Statement

As an SDK consumer, I want pure generator functions in the `./deploy` subpath so that I can compute deploy configuration (headers, redirects, GitHub Pages artifact metadata, and a deploy plan) from a `ReleaseManifest` without any I/O, network, or host dependencies.

## Acceptance Criteria

### AC1: generateHeadersFile

- Function signature: `(manifest: ReleaseManifest) => string | undefined`
- Returns the text content of a Netlify/Cloudflare `_headers` file, or `undefined` when no custom headers apply.
- Deterministic: byte-for-byte identical output for the same input manifest (stable ordering of rules).
- Output derived only from `manifest.headerRules` and `manifest.headerSets`.
- The function reports no gaps and has no side effects: gaps for requirements the target cannot fulfil (for example `headers` on a target without header support) are reported by `computeDeployPlan` and `generateGitHubPagesArtifact`, not by this function.
- For a valid `ReleaseManifest`, the function never throws.

### AC2: generateRedirectsFile

- Function signature: `(manifest: ReleaseManifest, options?: { readonly includeProxies?: boolean }) => string | undefined`
- Returns the text content of a Netlify/Cloudflare `_redirects` file, or `undefined` when no redirects apply.
- Deterministic: byte-for-byte identical output for the same input manifest and options (stable ordering of rules).
- Output derived only from `manifest.redirects` and, when `includeProxies` is true, from `manifest.proxies`.
- For a valid `ReleaseManifest`, the function never throws.

### AC3: generateGitHubPagesArtifact

- Function signature: `(manifest: ReleaseManifest, outputDir?: string) => GitHubPagesArtifact`
- Returns a `GitHubPagesArtifact` object (metadata only), not a workflow file.
- `GitHubPagesArtifact` shape (from `src/deploy/index.ts`):
  - `outputDir: string` — the directory to upload (defaults to `"out"` when omitted)
  - `gaps: readonly DeployGap[]` — one per `manifest.requires` entry GitHub Pages cannot fulfil. GitHub Pages gaps are `headers`, `redirects` and `proxy` only: it serves `404.html` and extension-less `.html` URLs, so `notFound` and `cleanUrls` are supported, not gaps.
  - `environment: "github-pages"`
  - `permissions: { readonly pages: "write"; readonly idToken: "write" }`
- Deterministic: byte-for-byte identical output for the same input (stable ordering of gaps).
- Workflow text, the adapter `plan()` method, the OIDC workflow, and the environment setup are explicitly out of scope for this story and belong to the next story; this story returns only the `GitHubPagesArtifact` metadata value as typed in `src/deploy/index.ts`.

### AC4: computeDeployPlan

- Function signature: `(manifest: ReleaseManifest, hostTarget: HostTarget) => DeployPlan`
- Returns a `DeployPlan` object with exactly these fields (from `src/deploy/index.ts`):
  - `target: DeployTarget`
  - `capabilities: DeployCapabilities` — per-requirement boolean matrix for the target
  - `files: readonly DeployConfigFiles[]` — config files to write (each with `path` and `content`)
  - `gaps: readonly DeployGap[]` — a `DeployGap` for each entry of `manifest.requires` the target cannot fulfil; no other error signalling and no new error codes
  - Per-target `DeployCapabilities` (the implementation's matrix):
    - `github-pages`: `headers: false`, `redirects: false`, `proxy: false`, `cleanUrls: true`, `notFound: true`
    - `cloudflare-pages`: `headers: true`, `redirects: true`, `proxy: false`, `cleanUrls: true`, `notFound: true`
    - `netlify`: `headers: true`, `redirects: true`, `proxy: true`, `cleanUrls: true`, `notFound: true`
- Deterministic: byte-for-byte identical output for the same input (stable ordering of files and gaps).
- Gap reporting is part of the plan and the artifact; no side effects. For a valid `ReleaseManifest`, the function never throws.

## Tasks (mapped to ACs)

| Task | Description                                                                                               | ACs     |
| ---- | --------------------------------------------------------------------------------------------------------- | ------- |
| T1   | Add `generateHeadersFile` implementation in `src/deploy/generators.ts`                                    | AC1     |
| T2   | Add `generateRedirectsFile` implementation with `includeProxies` option                                   | AC2     |
| T3   | Add `generateGitHubPagesArtifact` implementation returning `GitHubPagesArtifact` metadata                 | AC3     |
| T4   | Add `computeDeployPlan` implementation returning `DeployPlan` with target, capabilities, files, gaps      | AC4     |
| T5   | Export all four functions from `src/deploy/index.ts`                                                      | AC1–AC4 |
| T6   | Add golden tests in `tests/deploy/generators.test.ts` using synthetic manifests only                      | AC1–AC4 |
| T7   | Add purity tests verifying no I/O, network, environment, credentials, or child processes in `dist/deploy` | AC1–AC4 |

## Dev Notes

- The `./deploy` subpath imports only `zod`, types from `src/contracts` and its own modules under `src/deploy` (the deploy leaf rule in `scripts/verify-boundaries.mjs`); `src/schema` is not reachable from `deploy`.
- No new runtime dependencies.
- No new `dist/deploy` files and no new tsdown entry: the four generators are bundled into the existing `dist/deploy/index.mjs` entry; the allow-list line in `scripts/verify-package.mjs` remains `/^dist\/deploy\/index\.(?:mjs|d\.ts)$/`.
- CLI `deploy` command, host CLI adapters, and the adapter `plan()` method are out of scope.
- Synthetic data only in tests and documentation; no platform details, no real tenant identifiers.

## Test Plan (for the later implementation task)

- Golden files with synthetic manifests only: generated output is compared byte-for-byte against golden files, with stable ordering of rules and files.
- Negative cases, each with a concrete expected outcome; no new error codes are introduced:
  - A manifest with no header rules and no header sets: `generateHeadersFile` returns `undefined`.
  - A manifest with an empty `redirects` array and no proxies: `generateRedirectsFile` returns `undefined`, with and without `includeProxies`.
  - A manifest with redirects but no proxies: `includeProxies: true` produces the same bytes as the default call.
  - A manifest whose `requires` entries exceed what the target supports: `computeDeployPlan` marks each unsupported requirement `false` in `capabilities` and returns one `DeployGap` per unmet requirement in `gaps`.
  - A manifest that requires headers or redirects on GitHub Pages: `generateGitHubPagesArtifact` reports each unmet requirement in its `gaps`.
  - Every valid manifest returns a value without throwing.
- Purity tests proving no network, filesystem, environment, or credential access and no child process use in `dist/deploy`.

## Security Check

The `dist/deploy` bundle must remain a pure leaf:

- **verify-boundaries.mjs** enforces that `deploy` imports only `zod`, `src/contracts` and `src/deploy`, and scans `src/deploy` for `fetch`, `node:` built-ins and environment reads. Credential patterns are covered by **verify-neutrality.mjs**.
- **verify-package.mjs** forbids `node:child_process` and `process.env` in `dist/deploy` and keeps the single allow-list line `/^dist\/deploy\/index\.(?:mjs|d\.ts)$/` unchanged.
- New `src/deploy/generators.ts` is bundled into `dist/deploy/index.mjs` via the existing tsdown entry; no new emitted file.

## Files the Later Implementation May Touch

- `src/deploy/generators.ts` (new file, internal to the bundle)
- `src/deploy/index.ts` (exports the four functions; deploy contracts are defined here)
- Tests: `tests/deploy/generators.test.ts` (new)

## Gates to Run

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test`
- `pnpm build`
- `pnpm verify`
