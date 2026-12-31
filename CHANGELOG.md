# Changelog

All notable changes to `@botanarede/sdk` are listed here. While the package is `0.x`, every release bumps the patch
version, including a breaking one, which is listed under a "Breaking" line with a migration note. A minor bump happens
only for a large milestone, by owner decision.

## 0.3.1 - 2026-12-31

### Added

- `@botanarede/sdk/connectors`: optional `listSessions` and `listPlans` on `StudioSystemPort`, with typed rows
  (`StudioSessionSchema`, `StudioPlanSchema`, `STUDIO_PLAN_PERIODS`), `StudioListSessionsInputSchema` and
  `splitSessionWindows` for ranges longer than `STUDIO_SESSIONS_MAX_WINDOW_DAYS` (7).
- The `permission_denied` provider-answer code, appended to `CONNECTOR_ERROR_CODES`.
- `@botanarede/sdk/connectors/testing`: the studio fake scripts a `permission_denied` read scenario
  (`STUDIO_READ_FAKE_SCENARIOS`), and the conformance kit checks the reads a port implements: error mapping, page and
  row shape, row count, declared capability and no credential in results. A port without the reads gets no new check.

## 0.3.0 - 2026-12-28

Minor release by owner decision: design tooling, site texts and locales, more theme and layout options, pluggable
browser attestation and agent tool contracts. No subpath or exported symbol is removed or renamed.

### Breaking

- `ContactSection` and `ContactSectionConnected` no longer take `api`, `apiConfigured` or `onSubmit`. They draw the
  declared form named by `form` (default `contact`); the render engine wires it, and a host that uses
  `@botanarede/sdk/react/components` directly passes `renderForm`.
- A page without an API client shows the contact links and no form. The disabled form and its notice are gone, so
  `unavailableMessage` and `fallbackEmail` have no effect. The sections' `fields` prop is deprecated: stored documents
  still parse, and rendering ignores it.
- Text props that a component already read but did not declare are now declared, so a value of the wrong type is a
  validation error.
- Page backgrounds are written to the shared theme stylesheet, not to an inline `<style>` in each page. A publisher
  must publish every file and header rule of the release.

### Added

- `@botanarede/sdk/design`: the `DesignPatch` contract (`theme.setToken`, `section.setProps`), the
  `DesignSourceAdapter` port with a structured-tree adapter, and DTCG token export and import for colours and font
  families.
- `describeRegistry()` and `THEME_FIELD_CLASSES`: a design manifest of the components and the theme, with the kind and
  layer of editable fields.
- `ItemShowcase` and new layout options on existing components, header and footer. New props are optional.
- `@botanarede/sdk/attestation`: a pluggable browser attestation port, with the optional `./attestation/app-check`
  adapter (`firebase` is an optional peer) and an `attestation` option on `renderRelease`.
- Theme tokens for headings, links, section layout and the form error colour.
- A shared `/_cms/theme.css`, the `themeCss` function, neutral markup hooks (`data-cms-page`, `data-cms-part`) and the
  theme CSS contract version (`themeCssContract`, also recorded in the release manifest).
- `@botanarede/sdk/text`: the default text catalogue (`en`) and `uiText`, with `extractText`, `applyText` and
  `isTextOnlyDiff`. Rendered output carries no literal text outside props and the catalogue.
- Each release publishes a text file per locale, and a page applies a newer one after hydration.
- Site locales: `site.locales`, `translations`, `site.uiText`, pages under `/<code>` and a header language switcher.
- Dock settings form: options that depend on another field (`onFieldChange`) and error texts linked to their inputs.
  Host input slots must pass `aria-invalid` and `aria-describedby` to their control.
- `@botanarede/sdk/agent-tools`: agent tool definitions (schemas, side-effect class, required capability). Contracts
  only.

### Internal

- Repository only (not in the package): a local Storybook workshop generated from the design manifest.

## 0.2.1 - 2026-12-27

A connector settings form and configure flow for the dock. Nothing is removed or renamed.

### Added

- `@botanarede/sdk/dock` (framework-free): the connector settings form model and a configure flow with the steps
  Connector, Settings, Credentials and Test (`createDockSettingsForm`, `toDockSettingsSubmit`,
  `createDockConfigureFlow`, `DOCK_CONFIGURE_STEPS` and their types). (#83)
- `@botanarede/sdk/react/dock`: `DockConfigure` and `DockSettingsForm`, with `DOCK_CONFIGURE_STEP_LABELS` and
  `DOCK_SETTINGS_ERROR_MESSAGES`. Secrets are write-only: never prefilled, and the host receives only the ones the user
  typed.
- `docs/dock.md` documents the form and the flow.
- A consumer who does not import the new symbols is unaffected by them.

### Changed

- The React pair inlined in `/react/render/engine` and in the browser runtime of `/react/render/engine-assets` is
  19.3.1 (was 19.2.7), so the runtime file name, which carries its content hash, changes.

### Internal

- The component registry has one file per contract, and behaviour kinds are one typed table. No public change.
- Repository only (not in the package): one conformance case file per component with coverage keyed to the registry, a
  contract test that limits keys, timers and listeners in React components, documentation site pages generated from the
  package sources with link checks, built in CI, and the neutrality check over the site and the docs.
- Development dependencies and CI actions updated, including TypeScript 6, Vitest 5, Vite 8.4 and tsdown 0.23.

## 0.2.0 - 2026-12-26

Minor release by owner decision: every React module now lives under `/react`, so an import path says whether it needs
React. The old paths are removed with no alias.

### Breaking

| Before                                    | After                                        |
| ----------------------------------------- | -------------------------------------------- |
| `@botanarede/sdk/components`              | `@botanarede/sdk/react/components`           |
| `@botanarede/sdk/dock/react`              | `@botanarede/sdk/react/dock`                 |
| `@botanarede/sdk/render/engine`           | `@botanarede/sdk/react/render/engine`        |
| `@botanarede/sdk/render/engine-assets`    | `@botanarede/sdk/react/render/engine-assets` |
| React SSR symbols of `/render` (below)    | `@botanarede/sdk/react/render`               |
| `tabs[].content` (contact tab components) | `tabs[].sections`                            |

- The React SSR symbols that leave `@botanarede/sdk/render` are `renderRelease`, `renderPage`, `bindingPlansOf`,
  `routeFile`, `RUNTIME_PATH_PATTERN`, `robotsTxt`, `sitemapXml`, `jsonLdBlocks`, `tagBootstrap` and the types
  `CspOrigins`, `EngineAssets`, `EngineFile`, `RenderData`, `RenderInput`, `RenderPageResult` and
  `RenderReleaseResult`. `/render` keeps the framework-neutral release helpers, which `/react/render` also exports.
- `tabs[].content` is removed from `ContactTabs` and `ContactTabsAdvanced`. A tab definition is now strict: a document
  that still carries `content` is rejected.

### Added

- Repository only (not in the package): a framework-neutral component conformance kit with a React harness under
  `tests/`, a framework adapter table in the boundary check and a test that every framework-free entry loads with no
  framework installed.
- A component authoring standard for new components, in the repository's contributor guidelines.

### Fixed

- `ContactTabsAdvanced` renders the sections of its tabs.

## 0.1.9 - 2026-12-25

Model gateway port and its conformance kit, both optional. They add to the connector subpaths and append two error
codes.

- `@botanarede/sdk/connectors`: the model gateway port (`ModelGatewayPort`: `capabilities()` and `run()`), its types
  (`ModelRunRequest`, `ModelRunInput`, `ModelRunResult`, `ModelCapabilityId`) and its capability catalogue
  (`MODEL_CAPABILITIES`, id `model.completions.create`). Shapes only.
- `CONNECTOR_ERROR_CODES` gains `timeout` and `invalid_output`, appended last. No existing code changes. The studio and
  messaging result types that use `ConnectorErrorCode` widen to include them, so an exhaustive switch over those results
  needs the two new cases. The studio and messaging fakes do not script them.
- `@botanarede/sdk/connectors/testing`: `createModelFake` (scripted answers to a synthetic run) and
  `runModelConformance`, with the same report shape as `runConformance`.
- Kit fixes: in `runConformance`, the timeout check also covers list calls, so a list call that never settles fails it;
  `createMessagingFake` accepts `settings` and `credentials` overrides; in `runMessagingConformance`, the leak check also
  matches JSON-escaped values.
- `docs/connectors.md` documents the model gateway port and kit.
- Repository only: the boundary check reads a framework adapter table; a documentation site with a component playground;
  ADR 0002 records the framework adapter layout.
- A consumer who does not import these subpaths is unaffected.

## 0.1.8 - 2026-12-24

Messaging channel port and its conformance kit, both optional and additive to the connector subpaths.

- `@botanarede/sdk/connectors`: the messaging channel port (`MessagingChannelPort`: `capabilities()`, `testSend()` and
  `parse()`), its result types (`MessagingTestSendResult`, `MessagingInboundSummary`) and its capability catalogue
  (`MESSAGING_CAPABILITIES`, ids `messaging.messages.create` and `messaging.media.get`). Shapes only.
- `CONNECTOR_ERROR_CODES` gains `rejected`, appended last: the provider refused the request for a reason other than the
  credential or the rate. No existing code changes.
- `@botanarede/sdk/connectors/testing`: `createMessagingFake` (a scripted send and synthetic inbound bodies) and
  `runMessagingConformance`, with the same report shape as `runConformance`.
- Kit fixes: in `runConformance`, the page-size check also fails a list of 100 items or fewer that ignores the page
  size; in both runners, a port call that never settles fails a named timeout check (`timeoutMs`, default 1000 ms)
  instead of hanging the kit, and a failing fake `context()` is its own named check instead of a throw.
- `docs/connectors.md` documents the messaging port and kit.
- A consumer who does not import these subpaths is unaffected.

## 0.1.7 - 2026-12-23

Connector contracts and a conformance kit, both optional.

- New subpath `@botanarede/sdk/connectors`: the contract an integration adapter is written against. It carries the
  connector manifest and field schemas (`defineConnectorManifest`, `parseConnectorConfig`), the capability catalogue
  and its naming rule, the shared list input and output shape, the closed set of error codes, the host `fetch` type and
  the studio port. Shapes only: no network code, no endpoint, and it imports only `zod`.
- New subpath `@botanarede/sdk/connectors/testing`: a runner-agnostic conformance kit (`runConformance`) that proves an
  adapter follows the contract, plus a scripted studio fake (`createStudioFake`, `createStudioFakeList`) with synthetic
  data. No test framework and no network.
- `docs/connectors.md` documents the contract and the kit; the README lists both subpaths.
- A consumer who does not import these subpaths is unaffected.

## 0.1.6 - 2026-12-23

Start trusts a live PID only when its port answers the preview token (audit item R-002).

- `startPreview` reported `already-running` for any live PID in the state file, so a PID reused by an unrelated
  process, or a port held by a foreign server, blocked a new preview. It now reports `already-running` only when the
  PID is alive and `127.0.0.1:<port>` answers the state's token (or the state is under 15 s old, see below);
  otherwise it removes the state, signals nothing and starts a fresh preview.
- `startPreview` and `stopPreview` share one verification (alive, and the port answers the token). `stopPreview`
  verifies twice, the second time right before the signal, and refuses to signal on any mismatch, which narrows the
  window in which the preview exits and its PID is reused between the check and the signal.
- A live PID whose state was written less than 15 s ago counts as a preview that is still starting: a second `start`
  reports `already-running` instead of orphaning it. After that, a live PID that does not answer the token is treated
  as gone: `start` removes the state and starts a new preview, and the old process is left running and untracked.
- `stopPreview` re-checks that the PID is alive after its last token probe and signals with no asynchronous step in
  between. A preview that exits while the second probe is in flight is reported `stale-removed` and nothing is
  signalled.

`botanarede init` pins the exact SDK version (audit item R-001).

- The scaffolded `package.json` depended on `^<running version>`. It now writes the exact running version, matching the
  README's `--save-exact` advice: while the SDK is `0.x`, a caret range accepts later patch releases, and a patch may
  break a site. Existing projects are not touched; to pin one, run `pnpm add --save-exact @botanarede/sdk`.
- `pnpm verify:consumer` expects the exact version.

## 0.1.5 - 2026-12-23

Stop kills only the preview it started.

- `botanarede stop` (`stopPreview`) signalled whatever PID the state file held, so a PID reused by an unrelated
  process was killed. `startPreview` now gives the preview process a random token (environment variable
  `BOTANAREDE_PREVIEW_TOKEN`) and records it in the state file; the preview server answers it on
  `GET /.botanarede/preview`, and `stopPreview` signals the PID only after `127.0.0.1:<port>` returns that token.
  Otherwise it removes the stale state, kills nothing and reports `stale-removed`. `PreviewDependencies` gains the
  optional `probeToken` (defaults to an HTTP request; tests inject a stub); `PreviewState` gains `token`;
  `startStaticServer` and `runDevServer` take an optional preview token; `PREVIEW_TOKEN_ENV`, `PREVIEW_PROBE_PATH`
  and `previewTokenFromEnvironment()` are exported from `/operations`.
- `FilesystemPort.writeFile` takes an optional `{ mode }`; the state file is written with mode `0600`.
- A state file from an earlier version has no token and is treated as invalid: `stop` removes it and kills nothing, so
  stop a preview that an earlier version started by hand.

Process executor without a shell.

- `NodeProcessExecutor` (from `@botanarede/sdk/operations`) no longer starts a shell: `exec` and `spawn` take an argv
  array (`ProcessCommand`, exported as a type), and each element reaches the process as one literal argument, so
  `$(...)`, `;` and spaces in an argument are inert. The string form still works but is deprecated: it is split on
  whitespace and nothing in it is interpreted by a shell, so shell syntax and quoted arguments that worked before
  no longer do. `PreviewConfig.command` and the workflow `previewOptions.command` accept the same `ProcessCommand`.
  `botanarede dev` passes an argv array. Processes still start detached and are stopped by process group.

Contained page content width.

- New optional `site.theme.layout.contentWidth`: an integer in px, 960 to 1600; the `layout` object is strict and has no
  other key. When it is set the engine emits `--cms-content-width:<n>px` and one rule,
  `.site-header~main{width:min(var(--cms-content-width),100% - 2rem);margin-inline:auto}`, after the hero rules: the
  sections sit in a centred column that keeps 1rem from each screen edge, the header and footer stay full width and
  the page background shows on both sides. A logo-only release has no site header, so the rule does not apply to it.
  A `full` hero fills the column; use it with a content width. A document without `layout` renders byte for byte as
  before.

Icons in EventGrid.

- The internal icon set (`src/components/icons.ts`, not exported) gains `calendar`, `clock`, `map-pin`, `utensils` and
  `wine`. Their shapes follow Lucide (ISC); the notice is in the new `NOTICE` file, which the package now ships
  (`files` and the pack allow-list gain `NOTICE`, as the licence requires).
- `EventGrid` shows a decorative icon (`aria-hidden`) before the date (calendar), the time (clock) and the location
  (map-pin). The text is unchanged, except that the location's `📍` emoji gives way to the map-pin icon. No new prop.
  A page without an `EventGrid` renders byte for byte as before.

Scaffold version range.

- `botanarede init` writes `"@botanarede/sdk": "^<version of the running SDK>"` into the new project's
  `package.json` (it wrote `^0.0.0`, which no published version satisfies, so `npm install` failed with ETARGET).
  `ScaffoldDependencies` gains the required `sdkVersion` field; the bin reads it from the package's own
  `package.json`. New `pnpm verify:consumer` (also a CI step) checks a new project from the packed tarball: init,
  install, build, dev answers 200, stop.

Fix: `react-markdown` stays an optional peer for `/render`.

- `@botanarede/sdk/render` no longer fails with `Cannot find package 'react-markdown'` when that peer is not installed.
  The engine loads it once at import time (a top-level `await` of a dynamic import) and only a missing package is
  tolerated. With the peer installed the rendered output is byte for byte the same, as is the browser runtime's
  behaviour (the runtime bundle inlines react-markdown; its hashed file name changes with the engine source). A page
  with a `MarkdownPage` section rendered without the peer fails with a message naming `react-markdown`; a page
  without one renders.
- `SiteDocumentProps` gains the optional `renderMarkdown`, which the host passes to render `MarkdownPage` sections.
- `@botanarede/sdk/react` still needs `react-markdown`: `CmsMarkdown` is exported from that entry and imports it
  statically. The README peer table now says so. `/components`, `/render/engine` (react-markdown inlined) and the
  framework-free entries do not need it.
- A packed-tarball test imports every entry with only the required peers and checks the result per entry.

EventGrid date-only values.

- Fix: an event `date` written as a day only (`YYYY-MM-DD`) now shows as that calendar day in any `timeZone`.
  It used to parse as UTC midnight and, in a zone west of UTC such as `America/Sao_Paulo`, showed the day before. The
  schema.org `startDate` follows the same rule (the day itself, with the zone's offset). A value with a time is
  unchanged.

EventGrid look options.

- New optional `EventGrid` props, all absent by default (the markup is then byte for byte as before): `titleColor`
  (the section title) and `cardTitleColor` (the card titles) take a plain CSS value (the theme's rule: no quote, `;`,
  braces, angle brackets, backslash or `url(`; the component ignores a value that breaks it); `cardTitleItalic: true` sets the card titles in italic; `ticketButton: "block"`
  draws the ticket button full width with uppercase text; `moreLinkVariant: "button"` draws the "more" link as an
  accent button, in both positions. They are section props, not theme keys: the engine and the theme are unchanged.

Link scheme allowlist (F-005).

- One internal allowlist (`src/core/safe-href.ts`, not exported from an entry) now guards every anchor `href` that
  comes from a document: `http`, `https`, `mailto`, `tel`, relative targets and `#` fragments pass unchanged;
  `javascript:`, `data:`, `vbscript:` and every other scheme are refused, including spellings a browser reads as the
  same scheme (case, leading or embedded control characters and spaces). A refused link renders without `href`
  (`EventGrid` card title and ticket button, `FloatingContact` and the footer map link and map image link are dropped
  instead). The sinks are the `EventGrid` more link, card title and ticket button, `HeroCarousel` call to action and
  actions, `CtaBanner`, `LunchSection`, `TextMedia`, `FloatingContact`, `AlbumGrid`, the `SiteFooter` quick, social,
  map and restricted links, and the site header menu and sheet. A document whose links are all allowed renders byte
  for byte as before. This is output hardening: who may publish a document stays decided by the backend.

## 0.1.4 - 2026-12-22

First public release.

Optional section reveal on scroll and page transitions, CSS only.

- New optional section field `reveal: "none" | "fade" | "rise"` (default `none`, next to `surface`; `REVEAL_NAMES`
  and `RevealName` are exported from the root entry). With `reveal` set to `fade` or `rise` and
  `site.theme.motion: "standard"`, the section is wrapped in `data-cms-reveal="<value>"` (on the same wrapper as
  `data-cms-surface` when both are set), and the engine emits one rule per used value: a CSS view-timeline animation
  from `opacity: 0` (plus `translateY(1rem)` for `rise`) to rest, on `--cms-motion-ease-enter`. The rules sit inside
  `@supports (animation-timeline: view())` and `@media (prefers-reduced-motion: no-preference)`, and print turns the
  animation off, so a browser without view timelines, reduced motion, printing and a page with JavaScript off all show
  the section at rest. No rule sets `opacity: 0` outside that guarded block.
- With `site.theme.motion: "standard"` the engine also emits `@view-transition { navigation: auto }` and the root
  group's duration (`--cms-motion-duration-base`) inside `@media (prefers-reduced-motion: no-preference)`: same-origin
  page loads crossfade where the browser supports cross-document view transitions and are unchanged elsewhere.
- With motion `none` or absent a section's `reveal` changes nothing: no wrapper and no rule. A document with no
  `reveal` and no `site.theme.motion` renders byte for byte as before (the browser runtime bundle, and so its hashed
  file name and the release id, changes with the engine). A document with `standard` motion gains the page
  transition rule.
- `@botanarede/sdk/motion` gains the framework-free `revealCss(values, port?)` and `pageTransitionCss(port?)`, and
  the `RevealValue` type. `MotionStylePort` gains `reveal(values)` and `pageTransition()`; a host adapter must
  implement both. `ResolvedInstance` carries `reveal` for `fade` and `rise` only, and `PlanRenderer` wraps such a
  section.

Carousel pause control, pause on hover and focus, and transition options.

- `HeroCarousel` shows a pause and play button after hydration whenever autoplay is on and there are two or more
  slides (server markup unchanged). It is the first element in focus order, has an `aria-label` ("Pause slides" or
  "Play slides", props `pauseLabel` and `playLabel`) and `aria-pressed`. Autoplay also waits while the pointer is
  over the carousel or focus is inside it, and goes on afterwards unless the visitor pressed pause; pressing play
  clears those holds. Under reduced motion there is no autoplay and no button. The theme's `hero.arrows: "light"`
  page rule (direct child buttons of the carousel) also styles this button. A manual slide change now restarts
  the countdown instead of ending autoplay for good.
- New optional prop `transition: "fade" | "slide" | "none"`. Absent keeps the original markup byte for byte. `fade`
  and `slide` keep every slide in the DOM and change the slide with a CSS transition on
  `--cms-motion-duration-slow` and `--cms-motion-ease-standard` (500 ms and `ease-in-out` when the theme sets no
  motion), `slide` moving a track with `transform: translateX`. `none` swaps instantly. Where
  `document.startViewTransition` exists, `fade` and `slide` run the change inside a view transition (only the slide
  area is captured, so the overlay, arrows and dots stay in place); the CSS transition is then off. Under reduced
  motion the change is always instant.
- `@botanarede/sdk/interactions` gains the framework-free `createAutoplayController` (ports `AutoplayScheduler` and
  `ReducedMotionPort`, default adapters `intervalScheduler` and `matchMediaReducedMotion`) and the
  `SlideTransitionPort` with two adapters, `viewTransitionAdapter` and `cssTransitionAdapter`. `HeroCarousel` is a
  thin React adapter over them. The `HeroCarousel` contract accepts `transition`, `pauseLabel` and `playLabel`.

Honest contact form states and framework-free form submission controller.

- New `@botanarede/sdk/forms` entry: the framework-free `createSubmitController` state machine
  (idle, pending, submitted, invalid, failed, unavailable) with double-submit guard and field-level
  error handling. It imports only `zod`; no framework, no DOM.
- `ContactSection` and `ContactSectionConnected` are now thin adapters over `createSubmitController`.
  They handle the full submission lifecycle: pending label with `aria-disabled`, success toast and form
  reset after submitted, field errors with `aria-invalid` and `aria-describedby` linking to error
  messages, failure keeps input and shows error toast. When not connected (no form+api or no onSubmit),
  fields are disabled and an unavailable notice with encoded mailto fallback is shown via
  `aria-describedby`.
- `ContactSectionConnected` prefers `ToastPort` over `dispatch` for toast notifications when both are
  available, falling back to dispatch when the port is absent.
- The render engine's `componentMap` now passes `api` to both `ContactSection` and
  `ContactSectionConnected` so form submission works in rendered pages.
- Toast region (`ToastPort`, `createDomToastRegion`) exported from `/behaviors`; the static toast
  handler uses token colors with `var()` fallbacks, no hex literals outside fallbacks.
- Core-without-framework test now imports `/forms` alongside root, `/contracts` and `/behaviors`.
- Toast severity stripes read `--cms-color-success`, `--cms-color-error`, `--cms-color-warning` and
  `--cms-color-info` (info falls back to the accent token), each with the previous colour as the `var()`
  fallback. `ContactSection` and `ContactSectionConnected` read an optional `failureMessage` prop the same
  way as `successMessage`; when set it replaces the failure toast text.

Native dialog conversion.

- New `@botanarede/sdk/interactions` entry: a framework-free core with `openModal`, `closeModal`, a
  `ModalPort` (default `nativeDialogModalPort`, a thin adapter over the native `<dialog>`) and focus helpers.
  Scroll lock, backdrop click, focus return and Escape come from the browser and this helper; React is not
  imported. The package `exports`, pack allow-list and boundary checks list the new entry.
- The menu sheet, `SectionDialog`, the `AlbumGrid` preview and the `MenuDisplay` fullscreen viewer are native
  modal `<dialog>` elements that exist only while open, so the server HTML of a page with no open dialog is
  byte-identical to the previous release. Opening moves focus into the dialog, Tab stays inside, and closing
  returns focus to the control that opened it.
- `MediaGallery` moves focus to the iframe when a video starts and `PhotoGallery` moves focus to the first
  photo revealed by "Show more".

Motion baseline.

- New optional theme key `site.theme.motion` (`"none"` or `"standard"`). With `standard` the engine embeds the motion
  tokens (`--cms-motion-duration-fast|base|slow` 120, 200 and 320 ms; `--cms-motion-ease-standard|enter|exit`;
  `--cms-focus-ring`), a focus ring on links, buttons, tabs and summary-like controls, hover and press transitions,
  a slide-in menu sheet, fading and scaling dialogs, a fading accordion answer and tab panel, and the toast's
  duration and easing, and writes `data-cms-motion="standard"` on `<html>`. Every rule animates only `transform` and
  `opacity` (plus colour, background and shadow on hover), uses `@starting-style` and discrete `overlay` and
  `display` transitions with no JavaScript timing, and an instant open or close is the fallback in a browser
  without them. One `prefers-reduced-motion: reduce` rule sets the three durations to `0ms`. A document without the
  key, or with `"none"`, renders byte for byte as before (the browser runtime bundle, and so its hashed file name
  and the release id, changes with the engine).
- New framework-free `@botanarede/sdk/motion` entry: the `MotionPreset` type, `MOTION_SCALE`, a `MotionStylePort`,
  its default CSS-variables adapter and `motionCss(preset, port?)`. It imports only the root entry (types) and
  itself, so it loads with no framework installed; the React components only consume the CSS. The package
  `exports`, pack allow-list and boundary checks list the new entry.
- The tab panels of `ContactTabs`, `ContactTabsAdvanced` and `MenuList` carry a React `key`, so a new tab is a new
  element the motion CSS can fade in; the markup is unchanged.
- The hello-world template sets `theme.motion: "standard"`.

Typed static behaviour handlers, a capability manifest and a conformance gate.

- New `@botanarede/sdk/behaviors` entry: the framework-free core with `STATIC_BEHAVIOR_HANDLERS`,
  `extendBehaviorHandlers` (duplicate kinds collide), the capability-manifest helpers, the conformance check and
  the default handlers written against `NavigationPort`, `ScrollPort` and `EventPort` with swappable DOM
  adapters. It imports only the root graph, `/contracts` and `zod`; the package `exports` and pack allow-list gain
  `dist/behaviors/index.mjs` and `dist/behaviors/index.d.ts`.
- The static engine and `CmsProvider` (whose `environment` prop is now optional) build their environment from the
  registry instead of an empty one, so `route-navigate`, `hash-navigate`, `external-link`, `tab-sync` and `toast`
  do their job in a static site. Rule-breaking payloads are `INVALID_PAYLOAD`; a failed dispatch logs one
  `console.warn` with the section id, kind and code. `RouteNavigatePayload` gains an optional `basePath`.
- Contracts gain optional `interactions` and `motion` manifest fields (absent reads as `[]`); every stateful
  built-in declares its interactions. CI fails when a declared kind has no handler or a declared interaction has
  no browser case. Validation warns `MISSING_BEHAVIOR_HANDLER` for a section whose component declares a kind
  nobody handles; registration is never refused.
- `RadarSection` cards are real links to `<basePath>radar/<slug-or-id>` (works without JavaScript, crawlable);
  dispatch only enhances the click and the link navigates itself when dispatch fails. Articles may also arrive
  through an `items` prop. A document without `RadarSection` renders the same markup as before; the browser
  runtime bundle changes because the handlers now ship in it.
- `ContactTabsAdvanced` sections in one tab group stay in sync through the `cms:tab-sync` document event without
  dispatching again.

Base-path-safe release URLs (0.1.4).

- New optional engine input `basePath` and CLI option `botanarede build --base-path <path>`: a release served
  under a path prefix (for example a project site) prefixes every same-origin URL it emits exactly once, so the
  browser runtime loads and the menu sheet opens there. Unset, the release is byte-identical to before.
- A release whose engine-owned URLs would answer 404 under the prefix is refused with a `dangling_url` problem.

Contained hero with rounded corners.

- New optional `site.theme.hero.layout` (`full`, the default, or `contained`), `width` (integer px, 960 to 1600; 1200
  when unset) and `radius` (`none`, `sm`, `md`: 0, 0.5rem, 1rem; `sm` when unset). With `contained` the engine emits
  `--cms-hero-width` and `--cms-hero-radius` and one page rule that centres the carousel at `min(width, 100% - 2rem)`
  with the radius and 2rem above and below; the slides are clipped to the radius and the arrows, dots and overlay stay
  inside the box. `width` and `radius` are read only with `contained`. The component, the crossfade and reduced motion
  are unchanged.
- A document without `layout` or with `full` renders the same files and manifest as before, a page with an overlay
  title, arrows and several slides included (the committed byte golden). The SDK adds no security control: the
  platform validates the bounds.

Hero title, arrow and dot tokens.

- New optional `site.theme.hero`: `titleColor` (a plain CSS colour value), `titleSize` (`md`, `lg`, `xl`: 2.5rem,
  3.25rem, 4rem) and `arrows` (`dark`, the default, or `light`). The engine emits `--cms-hero-title-color`,
  `--cms-hero-title-size` and, for `light`, `--cms-hero-arrow-bg` and `--cms-hero-arrow-color`, plus a page rule on the
  carousel title or buttons that reads them, only for the keys that are set; the component's inline style is
  unchanged. The light arrows are `#e5e7eb` circles with a `#111827` chevron.
- New optional `HeroCarousel` prop `dots` (boolean, default `true`): `false` hides the slide dots; the arrows and the
  keyboard keep working. The slide change still respects `prefers-reduced-motion`.
- A document without the new keys renders the same files and manifest as before, a page with an overlay title, arrows
  and several slides included (a committed byte golden). The SDK adds no security control: colour values are
  validated by the platform.

Current page in the site menu.

- The menu link whose `href` equals the page's route has `aria-current="page"`, in the inline menu and in the menu
  sheet (the home page for `/`); no other link has it. The marker is bold (`font-weight:700`), so it never depends on
  colour alone. A page that no menu link points at, and the not-found page, render as before.
- New optional `site.colors.navActive` colours the current link: the engine emits `--cms-color-nav-active` (also
  `colorTokens.navActive`), and the current link falls back to its own colour without it. A chrome surface can set its
  own `navActive` (`SURFACE_COLOR_KEYS` gains it); inside the header and its sheet the surface's value wins.
- The `aria-current` attribute and one CSS rule change the bytes of the pages that have a marked link; the
  Content-Security-Policy and the script hashes are unchanged. The SDK adds no security control: colour values are
  validated by the platform.
- Fix: header `logoSize` `lg` (8rem) is capped at the `md` height (5rem) below 769 px, so the sticky header stays
  compact on a phone.

Header layout in the site theme.

- New optional `site.theme.header.logoSize` (`sm`, `md`, `lg`: 3rem, 5rem, 8rem; 3rem stays the default), `nav`
  (`end` or `center`) and `navAlign` (`center` or `bottom`, the menu on the header's bottom line). The header carries
  `data-logo`, `data-nav` and `data-nav-align` for the keys that are set, and the engine adds the SDK's own CSS for
  them: closed values, never a value from the document. A centred menu is a three-column grid from 769 px; the menu
  never overflows (`min-width:0` on the nav, `white-space:nowrap` per link, links wrap to a second line), and below
  769 px the menu button replaces the inline menu as before.
- A document without these keys renders byte for byte as in 0.1.3, and the Content-Security-Policy is unchanged. The
  SDK adds no security control: who may set the header layout is decided by the platform.

Header and footer surfaces in the site theme.

- New optional `site.theme.header.surface` and `site.theme.footer.surface`, each one of the existing surface names
  (`primary`, `secondary`, `dark`, `light`). The header (and its mobile menu sheet) or the footer carries
  `data-cms-surface="<name>"`, the surface's scoped rule is emitted, and the chrome takes the surface's `bg`, `text`
  and `border` (nav link hover uses the surface `accent`). A surface the theme does not define is a
  `theme_surface_undefined` render problem at `site.theme.header.surface` (or `footer`).
- A document without `site.theme.header` and `site.theme.footer` renders byte for byte as in 0.1.3, and the
  Content-Security-Policy is unchanged. The SDK adds no security control: who may set a chrome surface is decided by
  the platform.

Self-host static deploy contracts.

- New subpath `@botanarede/sdk/deploy` with types (`DeployAdapter`, `DeployPlan`, `DeployResult`, `DeployCapabilities`,
  `HostTarget`) and generator contracts (`GenerateHeadersFile`, `GenerateRedirectsFile`, `GenerateGitHubPagesArtifact`,
  `ComputeDeployPlan`) for self-host static deploy to GitHub Pages, Cloudflare Pages, and Netlify. No process spawn, no
  network, no environment read, no credentials. The managed platform never imports this subpath.
- ADR 0001 narrows the SDK API rule: self-host static deploy contracts under `./deploy` only are allowed; everything
  else in the API rule stands.

## 0.1.3 - 2026-12-16

Per-page background in the site theme.

- New optional `site.theme.pageBackgrounds`: a record from a page `id` to the existing `background` shape (same
  closed syntax and image-path rule), at most 32 entries. A page with an entry renders that background in its own
  HTML, with `colors.bg` as the fallback colour; every other page renders exactly as before. There is no "no
  background" value.
- A key that is not a page `id` is an `invalid_document` render problem; an asset-path image that was not supplied in
  `assets` is a `theme_asset_missing` problem at `site.theme.pageBackgrounds.<pageId>.image`.
- A document without `pageBackgrounds` renders byte for byte as in 0.1.2, and the Content-Security-Policy is
  unchanged. The SDK adds no security control: who may set a page background is decided by the platform.

## 0.1.2 - 2026-12-15

Neutral tag manager field and a consent default of denied.

- **Breaking:** `site.gtmId` is replaced by `site.tagManager.containerId` (a safe token of at most 64 characters, for
  example `SYNTH01`); the SDK no longer checks a provider id format. `gtmBootstrap` is renamed `tagBootstrap`, and the
  page marker `data-gtm-container` is renamed `data-tag-container`. A document that still has `site.gtmId` fails
  validation with "`site.gtmId` was removed; use `site.tagManager.containerId`". There is no compatibility mapping.
- With a container set, the inline bootstrap pushes a consent default of `denied` for `analytics_storage`,
  `ad_storage`, `ad_user_data` and `ad_personalization` before the container start and the loader. A page without a
  container renders byte for byte as before. A page with a container changes: new inline script text (so a new
  Content-Security-Policy hash) and the renamed marker.
- New developer guide `docs/tag-manager-and-consent.md` and a README section "Tag manager and consent".

Migration:

| before 23.0                                                 | with 23.0                                  |
| ----------------------------------------------------------- | ------------------------------------------ |
| `site.gtmId: "<id>"`                                        | `site.tagManager: { containerId: "<id>" }` |
| `gtmBootstrap(id, loaderUrl)` from `@botanarede/sdk/render` | `tagBootstrap(id, loaderUrl)`              |
| `<script data-gtm-container="...">`                         | `<script data-tag-container="...">`        |

One line per site document; a document without `site.gtmId` stays unchanged: `jq 'if .site.gtmId then .site.tagManager = {containerId: .site.gtmId} | del(.site.gtmId) else . end' site.json`.

## 0.1.1 - 2026-12-14

Home-page primitives (additive).

- `/components` and the registry: four new components with contracts, `TextMedia`, `MenuList` (collection binding,
  tabs), `CtaBanner` and `FloatingContact`; the registry has 23 keys. All their props are optional.
- Additive optional props: `HeroCarousel` `overlay.align`, `arrows`, `prevLabel`, `nextLabel`; `PhotoGallery`
  `columns` and an optional section `title`; `EventGrid` `moreLink` and `moreLinkPosition` (now declared in the
  contract, so an invalid `moreLink` is refused by validation); `SiteFooter` `hours`, `hoursHeading`, `about` and
  `social[].icon`.
- `HeroCarousel`: the overlay container is no longer `aria-hidden`, so its heading, tagline and link reach assistive
  technology. This and the `target="_blank" rel="noopener noreferrer"` that an external (`http:` or `https:`)
  `EventGrid` `moreLink` now carries are the only element and attribute changes for an existing document; the inline section font-stack
  text is the other change (see Theme capabilities).

Theme capabilities (additive).

- `SiteSettings.theme` (optional): `fontFaces` and `fonts` (heading and body stacks), `background` and `surfaces`.
  `colors` takes `accent2`, `accent2Hover` and `accent2Contrast`. `Section.surface` (`primary | secondary | dark |
light`) wraps the section in `data-cms-surface`. New exports: `ThemeSchema`, `SURFACE_NAMES`, `SurfaceNameSchema`.
- `/render`: `RenderInput.assets` takes server-supplied files at content-addressed `/_cms/assets/<sha256>.<ext>`
  paths (`woff2`, `png`, `jpg`, `webp`), written as `immutable` release files. `themeCss` emits `@font-face`, font,
  second-accent, background and surface rules only for the fields that are set.
- `/contracts`: `RENDER_PROBLEM_CODES` appends `asset_invalid`, `theme_asset_missing`, `theme_surface_undefined` and
  `theme_font_undefined`.
- `/theme`, `/components`: `colorTokens` and the component `css` map gain `accent2`, `accent2Hover`, `accent2Contrast`
  (no default value is emitted). In the `ColorTokens` type the three keys are optional, so existing values of that
  type stay valid (not breaking); `colorTokens` itself is typed `Required<ColorTokens>`.
- With a body font stack set, the page `body` rule uses `var(--cms-font-body, system-ui,sans-serif)`, so the header and
  footer follow the token; without one the rule is unchanged.
- One-time release change: the inline section font stack becomes `var(--cms-font-body, <same stack>)`, so every page
  with sections has new bytes at its next render and the same computed style.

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
