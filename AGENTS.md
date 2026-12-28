# AGENTS.md - Agent Guidelines for @botanarede/sdk

## Project

- **Package**: `@botanarede/sdk`
- **CLI**: `botanarede` (`src/cli/bin/botanarede.mjs`, shipped as `dist/cli/bin/botanarede.mjs`)
- **Language**: TypeScript 5.5+ (strict), ESM only
- **Stack**: Zod 4, React 19, tsdown (build), Vitest (test), pnpm
- **License**: MIT

## Commands

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm verify          # boundaries, artifacts, neutrality, package allow-list (run after build)
npm pack --dry-run   # inspect the tarball file set
```

Full validation: `pnpm typecheck && pnpm test && pnpm build && pnpm verify`.

`storybook/` is a sibling dev app (own `package.json` and lockfile, not packed) with one generated story per registry
component. A new component needs a synthetic config in `website/fixtures/`, which both it and the docs site read.

## Entry points

Subpath exports: `.`, `./contracts`, `./deploy`, `./design`, `./agent-tools`, `./text`, `./behaviors`, `./interactions`, `./motion`, `./react`, `./theme`, `./react/components`,
`./operations`, `./render`, `./react/render`, `./react/render/engine`, `./react/render/engine-assets`, `./dock`, `./react/dock`, `./connectors`,
`./connectors/testing`, `./forms`, `./attestation`, `./attestation/app-check`. The `botanarede` bin has `init`, `dev`, `stop` and `build`.
`./render` exports the pure `themeCss` function, which returns the exact bytes the engine writes to `/_cms/theme.css` for the
same site, used surfaces, used reveal values and base path, the integer `themeCssContract` version of the selectors and
custom properties those pages rely on, and the frozen `THEME_FIELD_CLASSES` classification of the theme contract (`token`
or `structural`); `./react/render` re-exports `themeCss` and the root entry exports the classification. A `token` field
changes only the CSS file, a `structural` one also changes page markup.
The root entry also exports `describeRegistry()`, the versioned design manifest: per component key it carries category,
slots, binding kind, the capability manifest (behaviours, interactions, motion), editable-field annotations (`kind` and
`layer` by prop path) and props as JSON Schema, plus every theme field's class and the closed token-name list. It adds
no package entry.

```
src/
├── core/         # root entry: schemas, validation, manifest, registry, resolution
├── contracts/    # API contracts only: ports, endpoint shapes, roles, error codes
├── behaviors/    # framework-free behaviours core: dispatch, static handlers against ports, manifest, conformance
├── react/        # provider and hooks
│   ├── dock/        # React presentation of the dock
│   ├── components/  # React presentation blocks (props-driven)
│   └── render/      # React render engine and browser runtime bundle
├── theme/        # design tokens and presets
├── operations/   # local build/preview and Node adapters (no host deploy)
├── render/       # framework-neutral release helpers: base path, bindings, checks, theme CSS, parity
├── cli/          # scaffold service and the bin
├── interactions/ # framework-free modal, focus, autoplay and slide transition utilities
├── motion/       # framework-free motion tokens, style port and CSS variables adapter
├── forms/        # framework-free form submission controller
├── attestation/  # browser attestation port, development adapter and provider adapters (app-check/)
├── dock/         # framework-free dock core: store, keymap, markup, schemas
├── connectors/   # connector contracts and conformance kits (connectors/testing)
├── deploy/       # self-hosted static deploy contracts and artifact generators (runs no deploy)
├── design/       # strict design patch, source-adapter port, structured-tree adapter, DTCG tokens
├── agent-tools/  # agent tool definitions and JSON Schema export (contracts only, a leaf)
├── text/         # default text catalogue (`en`, a leaf) and the functions that read and write a document's texts
└── templates/    # bundled project templates
tests/            # Vitest suites; fixtures are synthetic
scripts/          # build helpers and verify-* gates
```

## Boundary rules

- Entries never reach each other except as `scripts/verify-boundaries.mjs` allows; no cycles.
- `/react/components` never imports `/react` or `/theme` internals by package name; root never imports optional entries.
  Where entry directories nest, a file belongs to the deepest one.
- `src/text` is a leaf: only `zod` and itself, no `fetch`, `node:` or env; only `src/text/document.ts` also reads
  `src/registry` and `src/schema` (the text annotations). Inside the SDK import the catalogue (`text/index.js`), never
  the entry (`text/entry.ts`). Every user-visible string under `src/react`
  and `src/behaviors` comes from a prop or from its catalogue (`tests/contract/literal-text.test.ts`).
- `src/agent-tools` is a leaf: only `zod` and itself, no `fetch`, `node:` or env, and no other source imports it. It
  holds definitions only; the operations it mirrors from `/design` are kept equal by a parity test.
- `src/contracts` is a leaf: it imports only `zod`, `src/schema` and itself, and does no I/O (no `fetch`, `node:`, env).
- `src/attestation` is a leaf: only `zod` and itself, no `fetch`, `node:` or env. Only `attestation/app-check` names
  `firebase` (an optional peer), and only with `import()`.
- The render engine (`src/react/render`) and the release helpers (`src/render`) are pure: no port, no `fetch` (one named
  data-file reader in `src/render/browser` excepted; it reads only the release's data and text files), no `node:`
  built-in, no environment read.

## API rule (absolute)

For anything API-related this package holds contracts only: TypeScript types, Zod schemas, port and adapter
interfaces, endpoint request/response shapes and error codes, under `src/contracts`. API implementations (handlers,
HTTP wiring, auth, tenant resolution, rate limits, secrets, data, mail or host adapters) never live here. Everything
that is not API (components, render engine, theme, schemas, registry, resolution, behaviours, react, client) is fully
implemented here. `pnpm verify` enforces this through the pack allow-list and signature scan in
`scripts/verify-package.mjs`; never widen the `files` list or the allow-list to make it pass.

## Neutrality (absolute)

This SDK is tenant-agnostic. Never commit credentials or identifiers of any real customer: names, domains, keys,
project ids, production URLs, screenshots or real data. Describe features generically and keep fixtures synthetic.
`scripts/verify-neutrality.mjs` fails on credential patterns and on any identifier in the `TENANT_DENYLIST`
environment variable (comma-separated, case-insensitive). Set it locally before committing; never commit its value.

## Theme CSS

`/render` is the home of the pure `themeCss` function. It is the only producer of the shared `/_cms/theme.css` bytes; the
React engine writes the file once with cache class `no-cache`, and pages link it instead of inlining it. Every rendered
page carries its page id in `data-cms-page` on `<body>`; each `pageBackgrounds` entry is a
`body[data-cms-page="<id>"]` rule in the shared file, so an entry changes no page HTML. Keep the function pure: no port,
no `fetch`, no `node:` built-in, no environment read.

Every rendered section keeps its id in `data-section-id`; the site header and footer carry the fixed
`data-cms-part="header"` and `data-cms-part="footer"` hooks. Hooks carry only ids already public on the page, never a
tenant value. `themeCssContract` starts at 1, is exported next to `themeCss`, is recorded in `cms-release.json`, and must
be bumped whenever a selector or custom property in the theme CSS changes.

## Component authoring standard

Every new component ships:

1. Its contract in `src/registry`, with serializable props only (`tests/contract/serializable-config.test.ts`).
2. Any state machine, keyboard map or timer as a framework-free controller in `src/interactions` (or `src/behaviors`
   for dispatch), as `createAutoplayController` in `src/interactions/autoplay.ts` does.
3. A React shell in `src/react/components` that only binds the controller to markup.
4. Styling through theme tokens (CSS variables), with no framework-specific styling library.

Existing components move to the standard only when other work already touches them, starting with `hero-carousel`,
`menu-display` and `section-dialog`. This standard alone does not call for a rewrite.

### Review checklist

A new component without a controller for its state, or without a conformance case, fails review against the
authoring standard above.

A conformance case is DOM-level and reusable by another framework adapter. Given a component key and props, it asserts
roles, ARIA state, keyboard behaviour, declared behaviour dispatch, missing-component and error behaviour, and cleanup
on unmount. The kit that runs these cases is in `tests/conformance/` (framework-neutral cases, React harness).

## Conventions

- Files `kebab-case.ts`; types `PascalCase`; functions `camelCase`; constants `SCREAMING_SNAKE_CASE`;
  component keys `PascalCase`.
- Conventional Commits; branches `feature/`, `fix/`, `chore/`.
- English only in code, comments, docs and messages.

## Error idioms

| Context                          | Idiom                                              |
| -------------------------------- | -------------------------------------------------- |
| Invalid tenant data (validation) | Collected `Error[]` in three buckets, never throw  |
| Runtime binding I/O failure      | Throw typed `BindingResolutionError`               |
| Behavior dispatch                | Return typed `BehaviorDispatchResult`, never throw |
| Not found (document/content)     | Return `null`                                      |
| Registry collision               | Explicit error, never last-write-wins              |
