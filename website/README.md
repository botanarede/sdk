# SDK documentation site

This site documents the SDK built from the same commit, not a published tarball. `@botanarede/sdk` is `link:..`,
so the API reference, the fixture gate and the playground all read the repository root build.

## Build

From the repository root, install and build the package first (`dist/` must exist):

```bash
pnpm install
pnpm build
```

Then install and build the site:

```bash
cd website
pnpm install
pnpm build
```

`pnpm build` checks that the site and the linked SDK resolve one `zod` copy before it checks fixture coverage and
builds the pages. Without `dist/`, the API reference fails with `Run pnpm build at the repository root first.`
