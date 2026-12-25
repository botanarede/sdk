# Tag manager and consent

This page is for developers who use the SDK to build a site. It describes the tag manager field of the site document,
what the render engine writes into every page, and the consent default.

## Security

Security is enforced by the server that implements the API contracts. Nothing here is a security control. The
container id is a value the server stores; the server decides whether the container loader renders at all. The
consent default is a privacy default, not an access control. Any value a page carries in the browser is an input
the server verifies, never a trust decision.

## The field

```json
{ "site": { "tagManager": { "containerId": "<container-id>" } } }
```

- `containerId` is a short opaque token: 1 to 64 characters, `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`. The SDK checks only
  that it is safe to place in an inline script and in a URL. The format of a specific provider's id is checked by the
  server that stores the value.
- No provider name appears in the field, the render API or the page marker.
- Without `site.tagManager` the page renders exactly as before: the inline script only creates `window.dataLayer`.

## What the engine renders

When `site.tagManager.containerId` is set, every page carries one inline script, marked
`data-tag-container="<container-id>"`. In this order, it:

1. creates `window.dataLayer` if it does not exist;
2. pushes the consent default (below);
3. pushes the container start event;
4. loads the container script, only when the platform passes `tracking: true` and a `tagLoader` URL to the engine.

Steps 1 to 3 run whenever a container id is set, so a page never has a container id without a consent default. Step 4
is the only one that sends traffic. The engine names no loader origin: previews and tests pass no `tagLoader` and send
nothing. The inline script's SHA-256 is part of the release manifest and the Content-Security-Policy; the
platform adds the provider's origins through `cspOrigins`. `tagBootstrap(containerId, loaderUrl?)`, exported from
`@botanarede/sdk/react/render`, returns the script text.

Components may push their own events to `window.dataLayer` (for example `EventGrid` on a ticket click). Those pushes
are plain objects and carry no personal data.

## Consent default

Before the container starts, the script pushes a consent default that sets four storage keys to denied:

| Key                  | Default  |
| -------------------- | -------- |
| `analytics_storage`  | `denied` |
| `ad_storage`         | `denied` |
| `ad_user_data`       | `denied` |
| `ad_personalization` | `denied` |

A container that supports these keys therefore starts with consent denied until something updates it. A consent
contract and banner that update the state are planned; until then nothing grants consent.

## Migrating from the old field

| before 23.0                                                 | with 23.0                                      |
| ----------------------------------------------------------- | ---------------------------------------------- |
| `site.gtmId: "<id>"`                                        | `site.tagManager: { containerId: "<id>" }`     |
| `gtmBootstrap(id, loaderUrl)` from `@botanarede/sdk/render` | `tagBootstrap(id, loaderUrl)`, `/react/render` |
| `<script data-gtm-container="...">`                         | `<script data-tag-container="...">`            |

Change each site document, for example:

```bash
jq 'if .site.gtmId then .site.tagManager = {containerId: .site.gtmId} | del(.site.gtmId) else . end' site.json
```

A document that still has `site.gtmId` fails validation with this message:

```text
`site.gtmId` was removed; use `site.tagManager.containerId`
```

The `jq` filter leaves a document without `site.gtmId` unchanged. There is no compatibility mapping.

## Checks

`tests/render/tag-manager.test.ts` and `tests/render/tag-loader.test.ts` cover the field, the refusal of the old key,
the consent default order and the page without a container. All data is synthetic.
