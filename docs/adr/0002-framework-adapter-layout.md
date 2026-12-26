# ADR 0002: Framework Adapter Layout

**Date:** 2026-12-25

**Status:** Accepted

## Context

The package ships a framework-agnostic core (schemas, validation, registry, resolution, theme tokens, contracts) and
one framework adapter, React. Today the React code is spread across several top-level source directories
(`src/react`, `src/components`, `src/dock`, `src/render`) and public subpaths (`./react`, `./components`, `./dock/react`,
`./render/engine`). A reader cannot tell from a path whether a module needs React.

Support for other frameworks (Vue, Angular) is planned. Before any of that code exists, the package needs one rule for
where framework code lives, how it is exported and how the boundary check decides which entry owns a file.

## Decision

**One directory and one path prefix per framework.**

- **React lives under `src/react`.** Its public subpaths start with `./react` (for example `./react`,
  `./react/components`, `./react/dock`, `./react/render`). No React code lives outside `src/react`.
- **The core stays framework-agnostic.** Every entry outside a framework prefix loads without any framework installed.
  A test imports each of these entries with no framework present.
- **Frameworks are optional peer dependencies.** `react`, `react-dom` and any later framework are declared in
  `peerDependencies` and marked optional in `peerDependenciesMeta`. A consumer who does not import a framework subpath
  does not need that framework.
- **Old paths are removed with no alias in 0.2.0.** The moved subpaths (`./components`, the former React dock subpath,
  the React render entries) are deleted from `exports`; no re-export or compatibility alias is kept. The 0.2.0 release
  notes carry a table from each old path to its new one.
- **The boundary check assigns each file to the deepest entry directory that contains it.** When entry directories
  nest (`src/react` and `src/react/components`), a file belongs to the deepest one, so each nested entry keeps its own
  import rules.
- **Shared data stays serializable.** Shared schemas and persisted props hold serializable data only, never a
  framework value. A schema test (`tests/contract/serializable-config.test.ts`) enforces it.
- **Static rendering is per framework.** Each adapter owns its static renderer under its own prefix. Framework-neutral
  release helpers stay outside the prefix; no renderer interface shared across frameworks is defined now.
- **An Angular adapter may ship as a separate package.** Angular's build tooling may not fit this package's build.
  This option is recorded, not validated by a build.
- **No Vue or Angular code is built now.** This decision fixes the layout only; the next framework adapter is a
  separate decision.

## Consequences

- A path tells the reader whether a module needs a framework: anything under `./react` does, nothing else does.
- 0.2.0 is a breaking release for consumers of the moved subpaths; they update import paths using the migration table.
- The boundary and package checks gain a framework adapter table and a test that every framework-free entry loads with
  no framework installed.
- Adding a framework later means adding one directory, one path prefix and one row in the adapter table.

## References

- ADR 0001: Deploy Subpath API Rule Narrowing (format and gate conventions)
- `package.json` `exports`, `peerDependencies` and `peerDependenciesMeta`
- `scripts/verify-boundaries.mjs`
