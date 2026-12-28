# @botanarede/sdk

Tenant-agnostic site SDK: schemas and validation, the component registry and resolution, React components and hooks,
design tokens, a pure render engine, API contracts, local build/preview tooling and the `botanarede` CLI.
ESM only, TypeScript declarations included.

## Install

```bash
pnpm add --save-exact @botanarede/sdk zod
```

Node.js `>=22.12` is required. Pin an exact version (see [Versioning](#versioning)).

## Entry points

| Import                                       | Contents                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `@botanarede/sdk`                            | Schemas, validation, manifest, registry, resolution, behaviours, tokens, DTO             |
| `@botanarede/sdk/contracts`                  | API contracts only: ports, endpoint request/response shapes, roles, errors               |
| `@botanarede/sdk/behaviors`                  | Framework-free behaviours core: dispatch, static handlers, manifest, gate                |
| `@botanarede/sdk/interactions`               | Framework-free modal, focus, autoplay and slide transition utilities                     |
| `@botanarede/sdk/motion`                     | Framework-free motion tokens, style port and CSS variables adapter                       |
| `@botanarede/sdk/forms`                      | Framework-free form submission controller                                                |
| `@botanarede/sdk/attestation`                | Browser attestation port, configuration schema and the development adapter               |
| `@botanarede/sdk/attestation/app-check`      | App Check adapter of the attestation port (`firebase` loaded on demand)                  |
| `@botanarede/sdk/dock`                       | Framework-free dock core: store, keymap, markup, schemas, connector settings             |
| `@botanarede/sdk/deploy`                     | Self-hosted static deploy contracts and artifact generators (runs no deploy)             |
| `@botanarede/sdk/design`                     | Strict design patch, source-adapter port, structured-tree adapter and DTCG tokens        |
| `@botanarede/sdk/agent-tools`                | Agent tool definitions: schemas, side-effect class, required capability (runs nothing)   |
| `@botanarede/sdk/text`                       | Default text catalogue (`en`) and `uiText`; `extractText`, `applyText`, `isTextOnlyDiff` |
| `@botanarede/sdk/react`                      | Provider and hooks                                                                       |
| `@botanarede/sdk/react/components`           | Props-driven React presentation blocks                                                   |
| `@botanarede/sdk/react/dock`                 | React presentation of the dock, connector settings form and configure flow               |
| `@botanarede/sdk/theme`                      | Design tokens and presets                                                                |
| `@botanarede/sdk/operations`                 | Local build/preview and Node adapters (no host deploy)                                   |
| `@botanarede/sdk/render`                     | Framework-neutral release helpers (base path, bindings, `themeCss`, `themeCssContract`)  |
| `@botanarede/sdk/react/render`               | React render engine (`renderRelease`, `renderPage`)                                      |
| `@botanarede/sdk/react/render/engine`        | The same engine with its React pair inlined, for server-side rendering                   |
| `@botanarede/sdk/react/render/engine-assets` | The browser runtime bundle and icon shipped with the package                             |
| `@botanarede/sdk/connectors`                 | Connector contracts: manifest, config parsing, capability catalogue, list shape          |
| `@botanarede/sdk/connectors/testing`         | Conformance kit and scripted fake for connector adapters (no test framework)             |

## Peer dependencies

| Peer             | Version    | Required for                                                              |
| ---------------- | ---------- | ------------------------------------------------------------------------- |
| `zod`            | `^4.0.0`   | Every entry                                                               |
| `react`          | `>=19`     | `/react`, `/react/components`, `/react/dock`, `/react/render` (optional)  |
| `react-dom`      | `>=19`     | `/react/render`; mounting the other React entries in a browser (optional) |
| `react-markdown` | `>=10`     | `/react`; `/react/render` for pages with Markdown (optional)              |
| `@types/react`   | `^19.2.17` | TypeScript consumers of the React entries (optional)                      |
| `firebase`       | `>=12`     | `/attestation/app-check` when a form asks for a token (optional)          |

Entries outside `/react` load with no framework installed. `/react/render/engine` carries its own React pair and
`react-markdown`, and `/react/render/engine-assets` imports no framework. Its browser runtime ships `firebase` as a
separate chunk, so a site rendered with the engine needs no `firebase` install.

## Forms and attestation

A form is declared once in the tenant schema. `DeclaredForm`, `ContactSection` and `ContactSectionConnected` load that
declaration from the API, draw it and submit it through the API client. The contact sections take a `form` prop (the
declaration name, default `contact`); their `fields` prop is deprecated and ignored. A page without an API client
shows the contact links and no form. The render engine wires the form itself; a host that uses `/react/components`
directly passes `renderForm`:

```tsx
<ContactSection {...props} renderForm={(request) => <DeclaredForm {...request} api={api} />} />
```

Every API call of a form carries an attestation token from a provider (`@botanarede/sdk/attestation`):
`token({ kind: "read" | "write" })` resolves to `{ ok: true, token }` or `{ ok: false, reason }` and never rejects.
The token is an input the server verifies; it grants nothing by itself. A failed token sends nothing, and the form
shows its failure message so the visitor can try again. If the form itself could not be loaded, the message comes with
a button, labelled like the submit button, that loads it again.

`renderRelease` takes an optional `attestation` next to `apiHeaders`, written into every page payload. It holds public
values only, all of them or none:

```ts
const attestation = { provider: "app-check", siteKey, apiKey, projectId, appId };
```

- Without it the runtime uses `devAttestation`, which sends `local-browser`: for a local page or an emulator. A
  production server refuses it.
- The App Check adapter uses the reCAPTCHA Enterprise `siteKey`, a standard token to read and a fresh limited-use
  token for each submit. It loads only when a page with a form asks for a token.
- On `localhost`, `127.0.0.1` and `*.localhost` it turns App Check debug mode on: the provider prints a debug token to
  the browser console, to register with your project. No debug token is ever configured in the SDK.
- Allow the provider in `cspOrigins`: `script` `https://www.google.com/recaptcha/` and
  `https://www.gstatic.com/recaptcha/`; `connect` `https://content-firebaseappcheck.googleapis.com` and
  `https://www.google.com/recaptcha/`; `frame` `https://www.google.com/recaptcha/` and
  `https://recaptcha.google.com/recaptcha/`.

## Behaviours

Every behaviour a registered component declares does its job in a static site. The static engine builds its
environment from the typed handler registry in `@botanarede/sdk/behaviors` (`STATIC_BEHAVIOR_HANDLERS`), never an
empty one: `route-navigate` assigns a same-origin path prefixed with the payload `basePath`, `hash-navigate`
scrolls, pushes the hash and focuses the target, `external-link` opens `http:`/`https:` URLs with
`noopener,noreferrer`, `tab-sync` emits a document `cms:tab-sync` event that same-group tab sections follow, and
`toast` emits `cms:toast` and renders an accessible live region. A payload that breaks those rules (a
cross-origin path, a `javascript:` URL) is an `INVALID_PAYLOAD` result, and a failed dispatch logs one
`console.warn` naming the section, kind and code instead of being dropped.

The handlers are written against ports (`NavigationPort`, `ScrollPort`, `EventPort`) with DOM adapters
(`createDomNavigation`, `createDomScroll`, `createDomEvents`), so each adapter can be swapped through
`createStaticBehaviorHandlers(ports)`. The registry is partial on purpose: kinds no built-in contract declares
(`dialog-open`, `dialog-close`, `fullscreen-media`) have no static handler. A host that registers a component
declaring one supplies the handler with `extendBehaviorHandlers` (a duplicate kind is a collision error) or
injects its own environment through `CmsProvider`'s `environment` prop; without that prop the provider uses the
static handlers (`useStaticBehaviorEnvironment()` from `/react`). Validation warns
(`MISSING_BEHAVIOR_HANDLER`) when a section declares a kind nobody handles, and registration is never refused.

Each contract also carries a capability manifest: `declaredBehaviors`, plus the optional `interactions`
(`menu`, `disclosure`, `tabs`, `dialog`, `carousel`, `gallery`, `form`) and `motion` (`transition`, `reveal`)
fields, read with `getCapabilityManifest`. The conformance check (`checkBehaviorConformance`) fails CI when a
declared kind has no handler or a declared interaction has no browser case.

`/behaviors` imports only the root graph, `/contracts` and `zod` — no framework and no `node:` built-in — and a
consumer that never imports it is unaffected. Vue and Angular adapters are planned over this same core; no code for
them is built yet.
[ADR 0002](https://github.com/botanarede/sdk/blob/main/docs/adr/0002-framework-adapter-layout.md) fixes where each
framework's code lives and how it is exported.

## Theme

The site theme is data in the site document, rendered by the engine as CSS variables (design tokens); components read
only those variables. Beyond `site.colors` (which also takes `accent2`, `accent2Hover` and `accent2Contrast` for a
second accent), the optional `site.theme` holds `fontFaces` and `fonts` (heading and body family stacks), `background`
(image, size, repeat, attachment, position) and `surfaces` (colours for `primary`, `secondary`, `dark` and `light`).
A section picks a surface with `surface`; it is wrapped in `data-cms-surface="<name>"`. Nothing is emitted for a field
that is not set.

`site.theme.header.surface` and `site.theme.footer.surface` (each one of the same surface names) give the site header
(and its menu sheet) and the site footer a surface: the element carries `data-cms-surface="<name>"` and takes that
surface's background, text, border and link hover colours. A surface the theme does not define is a
`theme_surface_undefined` render problem (path `site.theme.header.surface` or `site.theme.footer.surface`). Without the
fields the header and footer render as before.

`site.theme.header` also takes three optional layout choices: `logoSize` (`sm`, `md` or `lg`: a logo 3rem, 5rem or 8rem
high; 3rem without it), `nav` (`end`, or `center` to centre the menu) and `navAlign` (`center`, or `bottom` to put the
menu on the header's bottom line). Each key that is set adds a `data-logo`, `data-nav` or `data-nav-align` attribute on
the header and the SDK's own CSS rule for it; no free CSS value is accepted. The menu stays inside the viewport (links
wrap to a second line) and below 769 px the menu button replaces it as before. Without the keys the header renders as
before. A centred menu is exactly centred only while the logo is not wider than its share of the row; beside a very
wide logo the menu is pushed off the centre. Below 769 px a `lg` logo is shown at the `md`
height.

`site.theme.header.menuButton` is `text` (the default) or `icon`: below 769 px the latter shows a hamburger icon and
keeps the configured menu label as the button's accessible name.

`site.theme.footer.layout` is `columns` (the default) or `three`. The `three` layout places the logo/brand and social
icons, quick links, the location card and opening hours in a responsive grid, with the footer's about text below a
divider. The footer's `location.mapImage` stays a string with `location.mapAlt`; `location.hidden` removes the whole
location card. The card uses theme tokens only and never embeds an external map.

`site.colors.navActive` (optional) is the colour of the current page's menu link: the page's route is matched to the
menu links' `href`, the match gets `aria-current="page"` and bold text, and the colour applies to it in the inline menu
and in the sheet. A chrome surface (`site.theme.surfaces.<name>.navActive`) can set its own. Without the key the link
keeps its colour and is only bold; a page that no menu link points at renders as before.

`site.colors.danger` (optional) is the colour of form field error text, also settable per surface
(`site.theme.surfaces.<name>.danger`). It maps to `--cms-color-danger`; without the key the error text is `#b91c1c`.

`site.theme.hero` (optional) styles the hero carousel's overlay title and buttons: `titleColor` (a plain CSS colour
value, like the surface colours), `titleSize` (`md`, `lg`, `lg2` or `xl`: 2.5rem, 3.25rem, 3.5rem or 4rem; `md` is the
default and `lg2` is the 56px step), `titleSizeMobile` (the same closed values, emitted only at or below 768px so the
desktop `titleSize` is unchanged) and `arrows` (`dark`, the default, or `light`: light-grey circles with a dark
chevron). The engine emits `--cms-hero-title-color`, `--cms-hero-title-size` and, for `light`, `--cms-hero-arrow-bg` and
`--cms-hero-arrow-color`, plus page rules on the carousel title or buttons that read them, only for the keys that are
set; the component's own inline style is unchanged, so a page without the keys renders as before. The `HeroCarousel` section
also takes an optional boolean `dots` (default `true`): `false` hides the slide dots, and the arrows and the keyboard
keep working. The slide change still respects `prefers-reduced-motion`.

`site.theme.hero.layout` (`full`, the default, or `contained`) puts the carousel in a centred box with rounded corners
and 2rem above and below. With `contained`, `width` (an integer in px, 960 to 1600; 1200 when unset) is the box's
width, kept 1rem from each screen edge (`min(width, 100% - 2rem)`, so 358 px at 390 px), and `radius` (`none`, `sm` or
`md`: 0, 0.5rem or 1rem; `sm` when unset) rounds the corners. The engine emits `--cms-hero-width` and `--cms-hero-radius`
plus one page rule on the carousel, only for `contained`; `width` and `radius` do nothing without it. The slides are
clipped to the radius and the arrows, dots and overlay stay inside the box. The carousel's height stays its own
`height` prop. The slide change and the mobile image are unchanged.

`site.theme.layout.contentWidth` (optional, an integer in px, 960 to 1600) puts the page sections in a centred column of
that width. The engine emits `--cms-content-width` and one page rule on the `<main>` that follows the site header
(`min(contentWidth, 100% - 2rem)`, so it keeps 1rem from each screen edge: 358 px at 390 px). The header and footer stay
full width and the page background, which sits on `body`, shows on both sides. A logo-only release has no site header,
so the rule does not apply to it. A `contentWidth` outside the range or not an integer refuses the document. Without
`layout` the page renders as before. A `full` hero fills the column; a `contained` hero is its own `width`
(`min(width, 100% - 2rem)`) inside the column, so with a content width use a `full` hero to align it with the sections.

`site.theme.layout.sectionSpacing` is `md` (2rem, the inline value) or `lg` (4rem; 2.5rem below 769 px). The engine sets
only `padding-top` and `padding-bottom` on section roots inside `<main>`, so the inline 1rem side padding stays and the
site header, footer and other chrome are untouched. `site.theme.layout.sectionGap` is `none` (0), `sm` (1.75rem) or `lg`
(4rem); the engine sets `margin-top` on every top-level block of `<main>` after the first, so consecutive sections get the
gap (after the hero too) and the first one keeps its own spacing. Both are closed enums and are emitted only when set.
`site.theme.layout.heroGap` is `none` (0), `sm` (1.75rem) or `lg` (4rem), applied after the top-level block containing
the carousel. When `sectionGap` and `heroGap` both apply after the hero, the larger gap wins; the values are never
added together.

`site.theme.headings.size` is `md` (1.5rem, the inline value), `lg` (2.5rem), `xl` (`clamp(2.5rem, 4vw, 4rem)` with
line height 1 and 0.01em letter spacing) or fixed `2xl` (4rem). At and below 768px `xl` uses a 3rem (48px) floor; fixed
`2xl` stays 4rem through 701px and uses the 3rem floor at or below 700px. The rule selects `h2` section headings only;
the hero `h1`, card `h3` and footer headings keep their look.

`site.theme.surfaces.<name>.headingSize` uses the same closed sizes and overrides the global heading size only for
section headings in that surface. It lets panel surfaces use fixed `2xl` while other bands keep the responsive `xl`
clamp.

`site.colors.heading` is the site-wide section heading colour and `site.theme.surfaces.<name>.heading` overrides it on a
surface. They map to `--cms-color-heading`. The surface value is schema-checked as a plain CSS colour (so `;`, braces and `url(` are refused); the site value follows the existing `site.colors` sanitizing at emit. The
colour rule targets only headings that still carry the default inline heading colour and uses
`var(--cms-color-heading, var(--cms-color-text))`, so a surface-only heading colour falls back to the current text
colour on other surfaces. An `EventGrid` `titleColor` keeps its own colour. The hero keeps `theme.hero.titleColor`.

`site.theme.links` is a strict object with `color` (`accent`, `accent2` or `text`, resolved through the colour tokens so
it follows the surface) and `underline` (`none`, `hover` for underline on hover/focus, or `always`). The rules select
only anchors that use the shared text-link inline style: section links and footer links change, while button-styled
anchors (CTA, ticket, floating contact) and plain `mailto:` links do not. Nothing is emitted for an empty object or an
unset key.

`site.theme.pageBackgrounds` is an optional record from a page `id` to the same shape as `background`, at most 32
entries. Every rendered page carries its id in `data-cms-page` on `<body>`, and `/_cms/theme.css` selects the page's
override with `body[data-cms-page="<id>"]` (the `body` rule uses the page entry instead of the site `background`, and
`colors.bg` stays the fallback colour). A page without an entry, the not-found page included, carries the site
`background` or none. Adding, changing or removing an entry changes only the theme file and the release manifest: no
page's HTML changes, so a background can ship as a theme-only release. There is no "no background" value: a page that
should show no image gets none by not being listed while the site sets no `background`. A key that is not a page `id`
of the document is an `invalid_document` render problem (path `site.theme.pageBackgrounds.<key>`), and an image that
is an asset path and was not supplied in `assets` is `theme_asset_missing` (path
`site.theme.pageBackgrounds.<pageId>.image`). The engine checks that the document is consistent; who may set a page
background is decided by the platform.

The theme contract is classified once, in the frozen `THEME_FIELD_CLASSES` export (root and `@botanarede/sdk/render`):
`token` fields (`fontFaces`, `fonts`, `background`, `pageBackgrounds`, `surfaces`, `hero`, `layout`, `headings`,
`links`) change only the shared CSS file, while `structural` fields (`header`, `footer`, `motion`) also change page
markup and need a full render. A theme field added to the schema without a class fails the SDK's contract tests.

`describeRegistry()` (root entry) returns the versioned design manifest: each component's category, slots, binding
kind, capability manifest (behaviours, interactions, motion), editable-field annotations (`kind` and `layer` by prop
path) and props as JSON Schema, plus the theme field classes and the closed token-name list. The docs catalogue is
generated from this manifest, so tooling reads the registry without importing Zod schemas. `site.fields` annotates the
site settings' and page texts by document path.

### Texts of a document

`@botanarede/sdk/text` reads and writes every annotated text of a site document. `extractText(document)` returns
`key -> string` (site settings, header and footer, section props, page titles and SEO, plus the `ui.*` defaults);
empty or absent texts have no entry. `applyText(document, catalogue)` returns a new document and lists the keys it
ignored: unknown keys, links and other non-text paths are never written, and a changed `ui.*` string is stored in
`site.uiText`, which replaces the SDK's built-in strings on the site. `isTextOnlyDiff(before, after)` is true when only texts changed. A list item
keeps its key when the list is reordered, as long as it has an `id`, a link or an image; plain lists use the position.
`MenuList` sorts rows without `order` by name, so renaming them can reorder them.

A release also carries the texts of each site locale in `/_cms/text/<locale>.json` (cache class `data`, listed under
`text` in the manifest; schema `PublishedTextSchema` in `/contracts/render`). After hydration a page applies that file
when its `textRevision` (`RenderInput.data.textRevision`, absent reads as 0) is newer than the one it was rendered
with, without a page re-render. `<head>` tags keep the values of the render. A `site.locale` that is
not a BCP 47 language tag gets no text file.

### Locales

`site.locales` lists the locales of a site as `{ code, dir?, label? }`; the first is the default and equals
`site.locale`. With two or more, the release also holds every page under `/<code>` (`/<code>/index.html` for the home),
a language switcher in the header and its menu sheet, `hreflang` alternates (plus `x-default`) in each page head and in
the sitemap, and one `/_cms/text/<code>.json` per locale. A list with one entry, or none, renders as before; `dir` sets
the direction of `<html>`. A code may not equal the first segment of a page route.

`translations.<code>` of the document holds the texts of each non-default locale, by the keys of `extractText`
(`ui.*` strings included); the code is read in any spelling (`pt-br` is `pt-BR`). A key it does not give, or gives empty, shows the default-locale text and is listed in
`missingText` (`{ locale, key }`) of the `renderRelease` result; switcher labels are not listed. On a non-default
locale, links to page routes point at that locale's pages (links inside Markdown stay as written), sections that name no
`locale` format dates and prices with the page's, and inline menu rows keep the order of the default locale. Bound data
is not translated, and `/404.html` is in the default locale only.

The structured-tree adapter in `@botanarede/sdk/design` is all-or-nothing: a successful translation has empty
`lossy` and `refused` fidelity arrays, and any refusal returns no patch.

The token list holds the colour tokens (stored in `site.colors`) and `fontHeading` and `fontBody` (stored in
`site.theme.fonts.heading` and `.body`; the value is a comma-separated stack such as `Open Sans, sans-serif`). A host
that applies `theme.setToken` routes each token to its place. `exportDesignTokens(patch)` writes those operations as
DTCG `.tokens.json` text under one `theme` group, with colour values that are not hex kept under `$extensions`;
`importDesignTokens(document)` reads it back into a patch. Import reads only listed names, follows aliases up to a
depth cap, refuses cycles and never returns a partial patch. Other DTCG types are not translated.

Font files and background images reach the engine through the optional `RenderInput.assets`: bytes at
content-addressed paths `/_cms/assets/<sha256>.<woff2|png|jpg|webp>`, written as `immutable` release files. The
engine checks the path, hash and type so a release stays consistent; it does not authorize or validate the files, and
it names no font provider. A theme reference to an asset, font family or surface that is not there is a render problem
(`theme_asset_missing`, `theme_font_undefined`, `theme_surface_undefined`; `asset_invalid` for a bad asset).

### Component layout options

`PhotoGallery` takes `gap` (`none`, `sm`, `md`), `rounded` and `aspect` (`auto`, `square`, `portrait`, `landscape`).
Its older props, including `columns`, keep their exact previous markup; setting one of the new props opts the gallery
into its phone layout.

`EventGrid` takes `cardSize` (`auto`, `wide`, `full`) and `imageAspect` (`auto`, `landscape`, `portrait`, `tall`).
`TextMedia` takes `mediaSide` (`start`, `end`), which overrides the older `imagePosition`. `ItemShowcase` takes
`cardSurface`, a theme surface name for the list card; its details state follows the row id, not its position.

## CLI

The package installs a `botanarede` bin:

```bash
botanarede init [dir] [--template <name>] [--name <name>]  # scaffold site.json, package.json (SDK pinned to the exact running version) and .gitignore
botanarede build [--output <dir>]                         # render site.json into a static folder (default out/)
botanarede dev [--port <number>]                          # build, serve out/ on 127.0.0.1 and rebuild on change
botanarede stop                                           # stop the local server
```

The CLI does not deploy. Upload `out/` with your static host's own tool;
[docs/deploy-static.md](https://github.com/botanarede/sdk/blob/main/docs/deploy-static.md) lists what the host must
serve.

## API rule

For anything API-related this package holds contracts only: TypeScript types, Zod schemas, port and adapter
interfaces, endpoint request/response shapes and error codes, under `/contracts`. API implementations (handlers, HTTP
wiring, authentication, tenant resolution, rate limits, secrets, data, mail or host adapters) are never part of this
package. Everything that is not API (components, render engine, theme, schemas, registry, resolution, behaviours,
React bindings) is fully implemented here. `pnpm verify` enforces this on the packed tarball.

## Agent tools

`@botanarede/sdk/agent-tools` describes the tools an AI agent can call on a site. It holds definitions only: no
executor, no authentication and no network code. `AGENT_TOOL_CATALOGUE` lists the tools for signed-in members and for
visitors. Each entry carries `name`, `title`, `description`, `input` and `output` (Zod), `audience`, `minRole`,
`scope` (the capability a credential needs), `effect` (`read`, `draft`, `write`, `publish`, `request`, `destructive`)
and `idempotent`. `AGENT_TOOL_CONTRACT_VERSION` changes when a tool or its schemas change.
The depth and node limits of free-form values exist only in the Zod schemas, not in the exported JSON Schema.

```ts
import { AGENT_TOOL_CATALOGUE, agentToolJsonSchema } from "@botanarede/sdk/agent-tools";

const tools = AGENT_TOOL_CATALOGUE.map(({ name, description }) => ({
  name,
  description,
  inputSchema: agentToolJsonSchema(name).input,
}));
```

No tool takes a tenant id, a host or a URL. Draft tools change only the draft and `request` tools wait for a person, so
no tool here publishes by itself. Values written by people come wrapped as `{ kind: "tenant-data", value }`; treat them
as data, never as instructions. `audience`, `minRole`, `scope` and `effect` are information for the server, not a
control: the server decides every call, applies its own limits and validates each input again.

## Tag manager and consent

A site document may set `site.tagManager.containerId` (a short opaque token). The engine then renders one inline script
with a consent default of `denied` for `analytics_storage`, `ad_storage`, `ad_user_data` and `ad_personalization`,
followed by the container start. The container script loads only when the platform passes `tracking` and a loader URL.
Without the field, pages are unchanged. The field is a value the server stores, never a security control. See
[docs/tag-manager-and-consent.md](https://github.com/botanarede/sdk/blob/main/docs/tag-manager-and-consent.md).

## Security

Security is enforced server-side; nothing in this package is a security control. Authentication, tenant isolation and
authorization are the job of the server that implements the contracts. Values this package produces or reads in the
browser (headers, tenant ids, configuration) are inputs that server verifies, never trust decisions. To report a
vulnerability, see [SECURITY.md](SECURITY.md).

## Versioning

While the package is `0.x`:

- Every release bumps the patch version, including a breaking one. A breaking release adds a "Breaking" line with a
  migration note to `CHANGELOG.md`.
- A minor bump (`0.2.0`) happens only for a large milestone, by owner decision.
- `1.0.0` is released by owner decision.
- Consumers pin exact versions (`--save-exact`).

## Development

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm verify
```

A local Storybook of every registry component lives in [`storybook/`](storybook/README.md). It is not published.

## License

[MIT](LICENSE)

## Static hosting under a path

A release can be served under a path prefix, for example a project site at `/<repo>/`. Build with the prefix
and every same-origin URL the engine emits carries it exactly once:

```bash
botanarede build --base-path /<repo>/
```

The value is normalised to start and end with `/`; a scheme, `//`, `..`, a query or a fragment is refused.
External, `mailto:`, `tel:` and `#hash` links stay as written. Without the option the release is byte-identical
to a root-hosted one.
