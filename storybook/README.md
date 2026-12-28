# Component workshop

A local Storybook for every registry component, with controls and two synthetic themes. It is a development app:
it is not part of the published package and is not hosted anywhere. It links the SDK built from the same commit
(`link:..`).

## Run

From the repository root, install and build the package first (`dist/` must exist):

```bash
pnpm install
pnpm build
cd storybook
pnpm install
pnpm dev      # http://127.0.0.1:6006
pnpm build    # static output in storybook-static/
```

## How stories are made

`scripts/generate-stories.mjs` writes one story per component of `describeRegistry()` into `stories/generated/`
(not committed). `argTypes` come from the props JSON Schema and `args` from the synthetic config in
`../website/fixtures/`. A new registry component needs a fixture there; the root test suite fails without one.

- The **Theme** toolbar switches between the two themes in `src/themes.js`, rendered by `themeCss`.
- Args that the component contract refuses show the validation errors instead of the component.
- **Copy as DesignPatch** turns the current args into a `section.setProps` patch with the structured-tree adapter of
  `@botanarede/sdk/design`. The page and section ids are placeholders; replace them before applying the patch.
- Forms use an in-memory fake. Nothing is sent. `MarkdownPage` has no bound content and shows its empty state.
