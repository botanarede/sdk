![Botanarede SDK. Declare it once. A figure looks at a glass panel with curly braces, orbited by linked nodes.](https://raw.githubusercontent.com/botanarede/sdk/main/docs/assets/readme-hero.png)

# @botanarede/sdk

[![npm version](https://img.shields.io/npm/v/@botanarede/sdk)](https://www.npmjs.com/package/@botanarede/sdk)
[![CI](https://github.com/botanarede/sdk/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/botanarede/sdk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@botanarede/sdk)](https://github.com/botanarede/sdk/blob/main/LICENSE)

A TypeScript SDK that validates a site declared as one JSON document and renders it to static HTML, CSS and JavaScript.

The package holds the schemas, a registry of 24 components, their React implementation, the render engine, the theme, the
`botanarede` CLI and the contracts a server implements. ESM only, TypeScript declarations included.

## Install

```bash
pnpm add --save-exact @botanarede/sdk zod
```

Node.js `>=22.12` is required. Pin an exact version (see [Versioning](#versioning)). The React entries need more
packages (see [Peer dependencies](#peer-dependencies)).

## Quick start

Scaffold a site, install it and serve it on `127.0.0.1`:

```bash
npx @botanarede/sdk init my-site
cd my-site
npm install
npx botanarede dev    # builds, serves and rebuilds when site.json changes
npx botanarede stop
npx botanarede build  # writes the static files to out/
```

`init` writes a starter `site.json`. A smaller complete document looks like this:

```json
{
  "site": {
    "locale": "en",
    "title": "Example Studio",
    "baseUrl": "https://example.com",
    "colors": { "bg": "#ffffff", "text": "#1f2430", "accent": "#0b6e4f" }
  },
  "tenant": {
    "tenantId": "example-studio",
    "name": "Example Studio",
    "layouts": [{ "id": "site", "slots": [{ "id": "main" }] }],
    "pages": [
      {
        "id": "home",
        "title": "Home",
        "route": "/",
        "layoutId": "site",
        "sections": [
          {
            "id": "questions",
            "type": "FaqAccordion",
            "slot": "main",
            "props": {
              "heading": "Questions",
              "items": [{ "question": "Where are you?", "answer": "At the example address." }]
            }
          }
        ]
      }
    ],
    "metadata": { "version": "1.0.0", "createdAt": "2026-01-01T00:00:00.000Z" }
  }
}
```

`type` names a registered component and `props` are checked against its contract. The [examples](#examples) below read
this file.

## Capabilities

| Capability                     | Import                                       | What it does                                                                                             |
| ------------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Validate site documents        | `@botanarede/sdk`                            | Schemas and types, `validate`, the component registry, `describeRegistry`, resolution, the API client    |
| Render a static site           | `@botanarede/sdk/react/render`               | `renderRelease` and `renderPage`: pages, 404, sitemap, robots, theme CSS, texts and a release manifest   |
| Render without React installed | `@botanarede/sdk/react/render/engine`        | The same engine with its React pair and `react-markdown` inlined                                         |
|                                | `@botanarede/sdk/react/render/engine-assets` | The browser runtime bundle and icon the engine writes into a release                                     |
|                                | `@botanarede/sdk/render`                     | Framework-neutral release helpers: base path, bindings, `themeCss`, `themeCssContract`                   |
| Use the components in React    | `@botanarede/sdk/react/components`           | The 23 presentation blocks, driven by props                                                              |
|                                | `@botanarede/sdk/react`                      | `CmsProvider`, hooks, `PlanRenderer`, `CmsMarkdown`, `FormRenderer` and `DeclaredForm`                   |
| Build and preview from Node.js | `@botanarede/sdk/operations`                 | `buildSite`, local preview and Node adapters (no host deploy)                                            |
| Plan a self-hosted deploy      | `@botanarede/sdk/deploy`                     | Header, redirect and plan generators for GitHub Pages, Cloudflare Pages and Netlify (runs no deploy)     |
| Style with tokens              | `@botanarede/sdk/theme`                      | Design tokens and a Tailwind CSS 4 preset                                                                |
|                                | `@botanarede/sdk/motion`                     | Motion tokens, style port and CSS variables adapter                                                      |
| Exchange design changes        | `@botanarede/sdk/design`                     | `DesignPatch`, a source-adapter port, a structured-tree adapter, DTCG token import and export            |
| Read and translate texts       | `@botanarede/sdk/text`                       | Default text catalogue (`en`), `uiText`, `extractText`, `applyText`, `isTextOnlyDiff`                    |
| Handle behaviours and forms    | `@botanarede/sdk/behaviors`                  | Typed dispatch, static handlers, capability manifest, conformance check                                  |
|                                | `@botanarede/sdk/interactions`               | Modal, focus, autoplay and slide transition utilities                                                    |
|                                | `@botanarede/sdk/forms`                      | Form submission controller                                                                               |
| Attest browser requests        | `@botanarede/sdk/attestation`                | Attestation port, configuration schema and the development adapter                                       |
|                                | `@botanarede/sdk/attestation/app-check`      | App Check adapter of the port (`firebase` loaded on demand)                                              |
| Write connectors               | `@botanarede/sdk/connectors`                 | Contracts: manifest, config parsing, capability catalogue, list shape, studio, messaging and model ports |
|                                | `@botanarede/sdk/connectors/testing`         | Conformance kits and scripted fakes (no test framework)                                                  |
| Embed the dock panel           | `@botanarede/sdk/dock`                       | Store, keymap, markup, schemas, connector settings form model                                            |
|                                | `@botanarede/sdk/react/dock`                 | React presentation of the dock, the settings form and the configure flow                                 |
| Describe tools to an AI agent  | `@botanarede/sdk/agent-tools`                | Tool definitions: schemas, side-effect class, required capability (runs nothing)                         |
| Implement the server side      | `@botanarede/sdk/contracts`                  | API contracts only: ports, request and response shapes, roles, errors                                    |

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
separate chunk, so a site rendered with the engine needs no `firebase` install. React is the only framework with an
adapter in this release.

## Examples

Each example is a complete file, checked with TypeScript and run against version 0.3.0. Those that read `site.json` use
the document from the [quick start](#quick-start).

### Validate a document

`validate` checks the `tenant` part against the schemas and, when it gets a registry, the component types and props.
Problems come back as data; invalid input does not throw.

```ts
import { readFile } from "node:fs/promises";
import { createRegistry, V1_COMPONENT_CONTRACTS, validate } from "@botanarede/sdk";

const registry = createRegistry(V1_COMPONENT_CONTRACTS);
const { tenant } = JSON.parse(await readFile("site.json", "utf8"));
const { valid, errors } = validate(tenant, { registry });

console.log(valid); // true
for (const { path, code, message } of errors) console.error(path, code, message);
```

### Render a release

`renderRelease` does no I/O: it returns the files as data and the caller stores them. `botanarede build` runs the same
engine and writes the folder.

```ts
import { readFile } from "node:fs/promises";
import { canonicalJson, renderRelease, sha256Hex } from "@botanarede/sdk/react/render/engine";
import { ENGINE_ASSETS } from "@botanarede/sdk/react/render/engine-assets";

const document = JSON.parse(await readFile("site.json", "utf8"));
const result = renderRelease({
  document,
  identity: {
    tenantId: document.tenant.tenantId,
    revision: 1,
    configRevision: sha256Hex(canonicalJson(document)),
    kind: "full",
  },
  builtAt: new Date().toISOString(),
  data: { dataRevision: 0, publicTables: [], bindings: {} },
  engine: ENGINE_ASSETS,
  standalone: true,
});

if (result.ok) {
  for (const file of result.files) console.log(file.path); // /404.html, ..., /_cms/theme.css, /index.html, ...
} else {
  console.error(result.problems);
}
```

### Use one component in React

The components read colours and fonts from CSS variables, so the page must define them (`--cms-color-text`,
`--cms-color-border` and so on).

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { createStaticBehaviorEnvironment, dispatchBehavior } from "@botanarede/sdk/behaviors";
import { FaqAccordion } from "@botanarede/sdk/react/components";

const environment = createStaticBehaviorEnvironment();

const html = renderToStaticMarkup(
  <FaqAccordion
    sectionId="questions"
    dispatch={(payload) => dispatchBehavior(payload, environment)}
    heading="Questions"
    items={[{ question: "Where are you?", answer: "At the example address." }]}
  />,
);
console.log(html); // <section data-section-id="questions" ...
```

### Change the texts of a document

```ts
import { readFile } from "node:fs/promises";
import { SiteDocumentSchema } from "@botanarede/sdk";
import { applyText, extractText } from "@botanarede/sdk/text";

const site = SiteDocumentSchema.parse(JSON.parse(await readFile("site.json", "utf8")));

console.log(extractText(site)["page:home/section:questions/heading"]); // Questions

const result = applyText(site, { "page:home/section:questions/heading": "Frequently asked questions" });
if (result.ok) console.log(JSON.stringify(result.document, null, 2)); // the new site.json
```

### Import design tokens

`importDesignTokens` reads a DTCG document into a `DesignPatch`, or refuses it with a list of problems.

```ts
import { importDesignTokens } from "@botanarede/sdk/design";

const result = importDesignTokens({
  theme: {
    bg: { $type: "color", $value: "#ffffff" },
    fontBody: { $type: "fontFamily", $value: ["Open Sans", "sans-serif"] },
  },
});

if ("patch" in result) console.log(result.patch.operations);
// [
//   { op: "theme.setToken", token: "bg", value: "#ffffff" },
//   { op: "theme.setToken", token: "fontBody", value: "Open Sans, sans-serif" }
// ]
```

### Plan a self-hosted deploy

Run `botanarede build` first. The plan holds the config files to add to `out/` and what the host cannot serve.

```ts
import { readFile } from "node:fs/promises";
import { ReleaseManifestSchema } from "@botanarede/sdk/contracts";
import { computeDeployPlan } from "@botanarede/sdk/deploy";

const manifest = ReleaseManifestSchema.parse(JSON.parse(await readFile("out/cms-release.json", "utf8")));
const plan = computeDeployPlan(manifest, { target: "netlify", projectName: "example-studio" });

console.log(plan.files.map((file) => file.path)); // [ "_headers" ]
console.log(plan.gaps); // []
```

More examples: [connector manifest and conformance kit](https://github.com/botanarede/sdk/blob/main/docs/connectors.md),
[dock settings form](https://github.com/botanarede/sdk/blob/main/docs/dock.md) and [agent tools](#agent-tools).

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
consumer that never imports it is unaffected.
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
botanarede build [--output <dir>] [--base-path <path>]    # render site.json into a static folder (default out/)
botanarede dev [--port <number>]                          # build, serve out/ on 127.0.0.1 (default port 3000) and rebuild on change
botanarede stop                                           # stop the local server
```

The CLI does not deploy. Upload `out/` with your static host's own tool;
[docs/deploy-static.md](https://github.com/botanarede/sdk/blob/main/docs/deploy-static.md) lists what the host must
serve.

### Static hosting under a path

A release can be served under a path prefix, for example a project site at `/<repo>/`. Build with the prefix
and every same-origin URL the engine emits carries it exactly once:

```bash
botanarede build --base-path /<repo>/
```

The value is normalised to start and end with `/`; a scheme, `//`, `..`, a query or a fragment is refused.
External, `mailto:`, `tel:` and `#hash` links stay as written. Without the option the release is byte-identical
to a root-hosted one.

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

## Documentation

- [Changelog](https://github.com/botanarede/sdk/blob/main/CHANGELOG.md)
- [Connectors](https://github.com/botanarede/sdk/blob/main/docs/connectors.md)
- [Dock: connector settings](https://github.com/botanarede/sdk/blob/main/docs/dock.md)
- [Hosting the static folder](https://github.com/botanarede/sdk/blob/main/docs/deploy-static.md)
- [Tag manager and consent](https://github.com/botanarede/sdk/blob/main/docs/tag-manager-and-consent.md)
- [Architecture decisions](https://github.com/botanarede/sdk/tree/main/docs/adr)

## Contributing

Report bugs in [GitHub issues](https://github.com/botanarede/sdk/issues). Commits follow Conventional Commits, and
[AGENTS.md](https://github.com/botanarede/sdk/blob/main/AGENTS.md) holds the boundary rules and the component standard.
Run the full check before a pull request:

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm verify
```

A local Storybook of every registry component lives in [`storybook/`](storybook/README.md). It is not published.

## License

[MIT](LICENSE)
