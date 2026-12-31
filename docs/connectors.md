# Connectors

`@botanarede/sdk/connectors` holds the contract an integration adapter is written against: shapes only, no network code,
no endpoint and no provider. `@botanarede/sdk/connectors/testing` holds the conformance kit that proves an adapter
follows it. Both are framework-free and import only `zod`.

An adapter never reads the environment and never opens a network connection of its own. The host that runs it supplies
its settings, its opened credentials and a `fetch` bound to one base address; the adapter names only paths.

## Manifest

A manifest declares what an adapter is and what it needs. `defineConnectorManifest()` validates it and returns it typed;
it does no I/O and throws `ConnectorManifestError` (paths and reasons, never values) for an invalid manifest.

| Field          | Meaning                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------- |
| `adapterId`    | Neutral id, `^[a-z][a-z0-9-]{1,63}$`. No provider, product or tenant name.                     |
| `version`      | The adapter's own version string.                                                              |
| `contract`     | Integer contract version the manifest was written against (`CONNECTOR_CONTRACT_VERSION`).      |
| `port`         | The port the adapter implements, with the same pattern as `adapterId` (for example `studio`).  |
| `capabilities` | Capability ids the adapter serves, from the catalogue below. No duplicates.                    |
| `settings`     | Fields a deployment or tenant sets. Field keys are unique across `settings` and `credentials`. |
| `credentials`  | Fields that carry secrets.                                                                     |

```ts
import { CONNECTOR_CONTRACT_VERSION, defineConnectorManifest } from "@botanarede/sdk/connectors";

export const manifest = defineConnectorManifest({
  adapterId: "example-studio",
  version: "1.0.0",
  contract: CONNECTOR_CONTRACT_VERSION,
  port: "studio",
  capabilities: [],
  settings: [{ key: "endpoint", label: "Endpoint", type: "endpoint", required: true }],
  credentials: [{ key: "apiKey", label: "API key", type: "secret", required: true }],
});
```

## Fields and config parsing

A field is `{ key, label, type, required, options? }`. `key` matches `^[a-z][a-zA-Z0-9]{0,63}$`.

| Type       | Value                                                                       |
| ---------- | --------------------------------------------------------------------------- |
| `text`     | String, at most 1000 characters.                                            |
| `integer`  | Safe integer.                                                               |
| `select`   | One of `options`, which a `select` field requires and no other type allows. |
| `secret`   | String, at most 4096 characters. Write-only: a host never shows it back.    |
| `endpoint` | A short id (`^[a-z0-9][a-z0-9_-]{0,63}$`) the host resolves. Never a URL.   |

`parseConnectorConfig(manifest, { settings, credentials })` returns `{ ok: true, settings, credentials }` or
`{ ok: false, errors }`. Each error is `{ field: "settings.<key>" | "credentials.<key>", code }` with `code` one of
`required`, `invalid_type` and `invalid_value`. Only declared keys are read, and an error never carries the value. A
missing, `null` or empty value counts as absent. The platform API and a self-hosted host call the same function.

## Capability catalogue and naming

A capability id is `<domain>.<collection>.<method>`: three camelCase segments, matching
`^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*){2}$`. The method follows the standard method names of the
[API Improvement Proposals](https://google.aip.dev/130) (`list`, `get`, `create`, `update`, `delete`), plus `search` and
`cancel` where no standard method fits. Each catalogue entry is `{ id, effect }` with `effect` `read` or `write`.

The catalogue is append-only. An id never changes meaning; a breaking change is a new id. `STUDIO_CAPABILITIES`:

| Id                            | Effect  |
| ----------------------------- | ------- |
| `studio.sessions.list`        | `read`  |
| `studio.plans.list`           | `read`  |
| `studio.members.search`       | `read`  |
| `studio.contracts.list`       | `read`  |
| `studio.leads.create`         | `write` |
| `studio.trialBookings.create` | `write` |

An id is added to the catalogue together with the port method that serves it.

## List shape

Every list capability takes `{ pageSize?, pageToken? }` and returns `{ items, nextPageToken?, totalSize? }`.

- `pageSize` is an integer of at least 1. The default is 50 unless a capability documents another; a value above 100 is
  lowered to 100 (`normalizeListInput()` does both).
- `nextPageToken` is an opaque, non-empty string. The last page has none.
- Filters are typed input fields next to these two. A filter expression string is never accepted.

`ListInputSchema`, `listOutputSchema(item)` and `normalizeListInput()` implement the shape.

## Error codes

A port answers a provider's reply with a code instead of throwing. `CONNECTOR_ERROR_CODES` is closed and append-only:

| Code                 | Meaning                                                                      |
| -------------------- | ---------------------------------------------------------------------------- |
| `invalid_key`        | The provider refused the credentials.                                        |
| `invalid_key_format` | The provider refused the credentials as malformed.                           |
| `rate_limited`       | The provider asked the caller to slow down.                                  |
| `unreachable`        | No usable answer: network failure, timeout, redirect or a server error.      |
| `provider_error`     | Any other failure of the provider's answer.                                  |
| `rejected`           | The provider refused the request for a reason other than credential or rate. |
| `timeout`            | The attempt did not finish within the time the host allowed.                 |
| `invalid_output`     | The provider answered, but the output is not usable.                         |
| `permission_denied`  | The credential is valid but lacks the permission the read needs.             |

## The host fetch

`ConnectorFetch` is `(path, init?) => Promise<ConnectorFetchResult>`. The result is `{ kind: "ok", status, body }` (a
parsed JSON body), `{ kind: "invalid", status }` (an answer whose body is not JSON) or one of `redirect`, `timeout`,
`too_large` and `network`. It never throws. A path starts with a single `/` and holds no fragment; the host binds it to
its one base address.

`ConnectorContext` is `{ settings, credentials, fetch }`: everything the host injects into one adapter call.

## The studio port

`StudioSystemPort` has `capabilities()` and `testRead(context)`. `testRead` answers `{ kind: "ok", count }` or
`{ kind: <error code> }` and never throws for a provider's answer. The result carries no credential, token, header or
provider text.

`listSessions(context, input)` and `listPlans(context, input)` are optional: an adapter implements the ones whose
capability (`studio.sessions.list`, `studio.plans.list`) it declares. Both answer `{ kind: "ok", items, nextPageToken?,
totalSize? }` or `{ kind: <error code> }`, and never throw for a provider's answer.

- Rows are typed and carry no free text beyond one label. A session is `{ id, startsAt, endsAt, name, capacity, occupied,
available }` (`StudioSessionSchema`): an opaque id, ISO 8601 instants, whole numbers. A plan is `{ id, name, amount,
currency, period }` (`StudioPlanSchema`): `amount` is an integer in minor units, `currency` a three-letter upper-case
  code and `period` one of `STUDIO_PLAN_PERIODS`. `name` is at most 80 characters with no control character; it is
  provider text, so a host treats it as untrusted. A provider row that does not fit gives `provider_error`.
- `listSessions` takes `{ from, to, pageSize?, pageToken? }`. A range longer than `STUDIO_SESSIONS_MAX_WINDOW_DAYS` (7)
  is read in windows of at most that span; `splitSessionWindows(from, to)` computes them. `listPlans` returns only plans
  on sale.
- Paging follows the shared list rules: a default page size of 50, lowered to 100 above that, and no `nextPageToken` on
  the last page.
- A refusal for lack of permission answers `permission_denied`, not `invalid_key`. An empty list is a valid answer and is
  not proof that nothing is scheduled or on sale.

## The messaging port

`MessagingChannelPort` has three methods: `capabilities()`, `testSend(context, { to })` and `parse(settings, body)`.

- `testSend` sends one fixed test message (or the configured template) to `to` and answers `{ kind: "sent" }` or
  `{ kind: <error code> }`, and never throws for a provider's answer. The result carries no credential, recipient or
  provider text. A real send needs an opaque contact reference, which may hold a phone number or a provider user id; the
  adapter reads it from `to` and the host never logs it.
- `parse` is pure: it makes no request and never throws. The host calls it only after its own signature check. It
  returns `{ messageIds, statusUpdates, ignored }`; an event that belongs to another account counts as `ignored`.
- Verifying an inbound request and answering a subscription handshake are the host's job, not the port's, and have no
  capability id. The reply-window rule is a static adapter answer, not a provider operation, and has none either.

`MESSAGING_CAPABILITIES` is append-only, like the studio catalogue. The message kind (`text`, `template` or
`interactive`) is a typed input field of `messaging.messages.create`, never a separate id.

| Id                          | Effect  |
| --------------------------- | ------- |
| `messaging.messages.create` | `write` |
| `messaging.media.get`       | `read`  |

The port has no real-send or media method yet; each arrives additively, with its id already in the catalogue. `MessagingTestSendResult` is `{ kind: "sent" } | { kind: ConnectorErrorCode }`.

## The model port

`ModelGatewayPort` has two methods: `capabilities()` and `run(context, request)`.

- `request` is `ModelRunRequest`: `{ task, schemaId, input, timeoutMs }`, where `input` is `ModelRunInput`:
  `{ instructions, text, outputSchema, maxOutputTokens }`. The host builds every value; the SDK defines only the shape.
- `run` makes one attempt and answers `{ kind: "ok", output }` (the parsed JSON output, not validated by the port) or
  `{ kind: <error code> }`. It never throws for a provider's answer and never retries inside the adapter. The result
  carries no provider text, instructions or input.

`MODEL_CAPABILITIES` is append-only, like the other catalogues. The task is a typed input field of
`model.completions.create`, never a separate id.

| Id                         | Effect |
| -------------------------- | ------ |
| `model.completions.create` | `read` |

## Conformance kit

`runConformance(port, fake?, options?)` returns `{ passed, checks }`, where each check is `{ name, ok, detail? }`. It
imports no test framework: assert on `report.passed` (or on the failing check names) in any runner. `detail` names what
failed and never carries a value read from the adapter.

```ts
import { runConformance, createStudioFake } from "@botanarede/sdk/connectors/testing";
import { it, expect } from "vitest";

it("follows the connector contract", async () => {
  const report = await runConformance(port, createStudioFake(), { manifest });
  expect(report.checks.filter((check) => !check.ok)).toEqual([]);
});
```

| Check                                              | Fails when                                                                                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `manifest is valid`                                | The manifest is missing or invalid.                                                                                                                |
| `contract version matches`                         | `contract` differs from `CONNECTOR_CONTRACT_VERSION`.                                                                                              |
| `capabilities are in the catalogue`                | The port or the manifest declares an id outside `STUDIO_CAPABILITIES`.                                                                             |
| `port and manifest declare the same capabilities`  | `capabilities()` and the manifest list different ids.                                                                                              |
| `capabilities have no duplicate id`                | The port declares an id twice.                                                                                                                     |
| `fake context can be built`                        | The fake's `context()` throws. Its failure is reported here and never as a throw of the port.                                                      |
| `testRead maps <scenario>`                         | For any variant of the scenario, the result is not exactly `{ kind }` (`{ kind, count }` for `ok`) with the expected code and count.               |
| `testRead settles within the timeout`              | A `testRead` or list call does not settle within `options.timeoutMs` (default 1000 ms); later variants, or later calls of that list, are not made. |
| `testRead never throws`                            | `testRead` throws in any scenario variant.                                                                                                         |
| `results carry no credential value`                | A result holds a synthetic credential or the scripted token, or cannot be serialised.                                                              |
| `requests name a path only`                        | A request path is not a single-slash path (a host, a scheme, a backslash or a fragment).                                                           |
| `list <name> lowers a page size above 100`         | A list subject returns more than 100 items for a `pageSize` of 1000, or more than one item for a `pageSize` of 1.                                  |
| `list <name> gives the last page no nextPageToken` | Paging never ends, a token repeats, an empty page has a token or the shape is wrong.                                                               |

When the port implements `listSessions` or `listPlans`, the kit also runs, per method, against the fake's scenarios (the
`testRead` ones plus `permission_denied`):

| Check                                        | Fails when                                                                                                                                                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<method> maps every scenario`               | An error scenario is not exactly `{ kind }` with its code; an `ok` page has extra keys, a row count other than `fake.expectedCount` or a row or page field (`nextPageToken`, `totalSize`) outside the typed shape; the call throws or never settles. |
| `<method> is declared as <id>`               | The port implements the method but `capabilities()` lacks its id (the reverse is not checked, since those ids already exist).                                                                                                                        |
| `<method> results carry no credential value` | A result holds a synthetic credential or the scripted token, or cannot be serialised.                                                                                                                                                                |

Page size and last-page paging of the reads are checked only through `options.lists`. The fake's default `ok` answer carries rows with only an `id`, so an adapter that maps real rows scripts its own `ok` variant and `expectedCount`; the kit does not compare row contents.

The list checks run for each entry of `options.lists`, a `{ name, list }` pair. The page-size check runs for a list of any
size: a list of 100 items or fewer cannot show the lowering, but it still fails when it ignores a `pageSize` of 1. Give the
subject more than 100 items so the check can observe the lowering itself; `createStudioFakeList(total)` is a correct list
function over synthetic items.

### The studio fake

`createStudioFake(options?)` returns a scripted `ConnectorFetch` with synthetic data only. Each scenario (`ok` or one error
code) has one or more variants, and the kit runs every variant and expects the same result from each. A variant is a list
of answers given in call order; the last answer repeats. `fake.script(scenario, variant = 0)` selects one and clears
`fake.calls`, the recorded `{ path, init }` of every request. `fake.context(manifest)` builds a `ConnectorContext` with
synthetic settings and credentials for a manifest.

| Scenario             | Default variants                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------- |
| `ok`                 | A `200` with `{ token }`, then a `200` with `{ items }` of three entries.                    |
| `invalid_key`        | Status 401 with no JSON body; status 401 with a JSON body.                                   |
| `invalid_key_format` | Status 422 with no JSON body; status 422 with a JSON body.                                   |
| `rate_limited`       | Status 429 with no JSON body; status 429 with a JSON body.                                   |
| `permission_denied`  | (list reads only) Status 403 with no JSON body; status 403 with a JSON body.                 |
| `unreachable`        | `network`; `timeout`; `redirect`; status 500 with no JSON body; status 503 with a JSON body. |
| `provider_error`     | Status 400 with no JSON body; status 400 with a JSON body; `too_large`.                      |

An adapter whose provider answers in another shape scripts its own variants and states what they stand for:

```ts
const fake = createStudioFake({
  answers: {
    ok: [
      [
        { kind: "ok", status: 200, body: { session: "synthetic-session" } },
        { kind: "ok", status: 200, body: { rows: [{}, {}] } },
      ],
    ],
  },
  expectedCount: 2,
  sensitive: ["synthetic-session"],
});
```

`sensitive` lists values (such as a token inside a scripted answer) that must never appear in a result.

## Messaging conformance kit

`runMessagingConformance(port, options?)` is the messaging port's counterpart of `runConformance`: a separate function,
because the two ports have different methods. `options` is `{ manifest?, fake?, timeoutMs? }`; `fake` defaults to
`createMessagingFake()`. The report has the same shape (`{ passed, checks }`).

```ts
import { runMessagingConformance } from "@botanarede/sdk/connectors/testing";
import { it, expect } from "vitest";

it("follows the messaging contract", async () => {
  const report = await runMessagingConformance(port, { manifest });
  expect(report.checks.filter((check) => !check.ok)).toEqual([]);
});
```

| Check                                             | Fails when                                                                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `manifest is valid`                               | The manifest is missing or invalid.                                                                                                        |
| `contract version matches`                        | `contract` differs from `CONNECTOR_CONTRACT_VERSION`.                                                                                      |
| `manifest names the messaging port`               | The manifest's `port` is not `messaging`.                                                                                                  |
| `capabilities are in the catalogue`               | The port or the manifest declares an id outside `MESSAGING_CAPABILITIES`.                                                                  |
| `port and manifest declare the same capabilities` | `capabilities()` and the manifest list different ids.                                                                                      |
| `capabilities have no duplicate id`               | The port declares an id twice.                                                                                                             |
| `fake context can be built`                       | The fake's `context()` throws.                                                                                                             |
| `testSend maps <scenario>`                        | For any variant of the scenario, the result is not exactly `{ kind }` with the scenario's own kind.                                        |
| `testSend settles within the timeout`             | `testSend` does not settle within `options.timeoutMs` (default 1000 ms) in any scenario variant.                                           |
| `testSend never throws`                           | `testSend` throws in any scenario variant.                                                                                                 |
| `results carry no credential value or recipient`  | A `testSend` or `parse` result holds a synthetic credential, the scripted values in `sensitive` or the recipient, or cannot be serialised. |
| `requests name a path only`                       | A request path is not a single-slash path (a host, a scheme, a backslash or a fragment).                                                   |
| `parse never throws`                              | `parse` throws for any inbound case, malformed ones included.                                                                              |
| `parse returns a summary`                         | A `parse` result is not exactly `{ messageIds, statusUpdates, ignored }` (strings and non-negative integers).                              |
| `parse counts only the own account`               | A `parse` result differs from the case's expected counts, for example another account's event is counted.                                  |

`detail` names the scenario variants or inbound cases that failed and never carries a value.

### The messaging fake

`createMessagingFake(options?)` returns a scripted `ConnectorFetch` for `testSend` and synthetic inbound bodies for
`parse`, with synthetic data only. It has the same `fetch`, `calls`, `variants()`, `script()` and `context()` as the
studio fake, plus `recipient` (the synthetic `to` the kit passes, which must never appear in a result), `account` and
`inbound`. `context()` fills the setting named by `options.accountSetting` (default `accountId`) with the fake's own
account id (`options.account`), so `parse` can tell the own account from another one.

The scenarios are `sent` and the codes a send can answer. `invalid_key_format` is not one of them: a send has no answer
that calls a credential malformed. `rejected` is one (the studio fake leaves it out).

| Scenario         | Default variants                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `sent`           | A `200` with `{ id }`.                                                                       |
| `invalid_key`    | Status 401 with no JSON body; status 401 with a JSON body.                                   |
| `rate_limited`   | Status 429 with no JSON body; status 429 with a JSON body.                                   |
| `unreachable`    | `network`; `timeout`; `redirect`; status 500 with no JSON body; status 503 with a JSON body. |
| `provider_error` | `too_large`.                                                                                 |
| `rejected`       | Status 400 with no JSON body; status 400 with a JSON body.                                   |

The inbound cases are `{ name, body, expected }` with the counts a correct adapter reports: the own account's events,
the same events for another account (all `ignored`) and malformed bodies (nothing counted). The defaults suit the
synthetic shape `{ account, messages: [{ id }], statuses: [{ id }] }`. An adapter whose provider sends another shape,
or answers a send differently, scripts its own `answers` and `inbound` (and `sensitive` for a value inside a scripted
answer). An adapter that needs a setting or a credential in a particular format passes `settings` or `credentials`, by
field key: each replaces the synthetic value, and an override credential must not appear in a result either.

```ts
const fake = createMessagingFake({
  answers: { sent: [[{ kind: "ok", status: 200, body: { reference: "synthetic-reference" } }]] },
  inbound: [
    { name: "own account", body: myOwnBody, expected: { messageIds: ["synthetic-1"], statusUpdates: 0, ignored: 0 } },
    { name: "other account", body: myOtherBody, expected: { messageIds: [], statusUpdates: 0, ignored: 1 } },
  ],
});
```

```ts
const formatted = createMessagingFake({ credentials: { accessToken: "synthetic.formatted.token" } });
```

## Model conformance kit

`runModelConformance(port, options?)` is the model port's runner. `options` is `{ manifest?, fake?, timeoutMs? }`;
`fake` defaults to `createModelFake()`. The report has the same shape (`{ passed, checks }`).

```ts
import { runModelConformance } from "@botanarede/sdk/connectors/testing";
import { it, expect } from "vitest";

it("follows the model contract", async () => {
  const report = await runModelConformance(port, { manifest });
  expect(report.checks.filter((check) => !check.ok)).toEqual([]);
});
```

| Check                                             | Fails when                                                                                                                                   |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `manifest is valid`                               | The manifest is missing or invalid.                                                                                                          |
| `contract version matches`                        | `contract` differs from `CONNECTOR_CONTRACT_VERSION`.                                                                                        |
| `manifest names the model port`                   | The manifest's `port` is not `model`.                                                                                                        |
| `capabilities are in the catalogue`               | The port or the manifest declares an id outside `MODEL_CAPABILITIES`.                                                                        |
| `port and manifest declare the same capabilities` | `capabilities()` and the manifest list different ids.                                                                                        |
| `capabilities have no duplicate id`               | The port declares an id twice.                                                                                                               |
| `fake context can be built`                       | The fake's `context()` throws.                                                                                                               |
| `run maps <scenario>`                             | For any variant, the result is not exactly `{ kind }` with the scenario's kind (`{ kind: "ok", output }` with the expected output for `ok`). |
| `run settles within the timeout`                  | `run` does not settle within `options.timeoutMs` (default 1000 ms); the remaining variants are then not run.                                 |
| `run never throws`                                | `run` throws in any scenario variant.                                                                                                        |
| `results carry no credential value or input text` | A result holds a synthetic credential, a value in `sensitive`, the instructions or the text, or cannot be serialised.                        |
| `requests name a path only`                       | A request path is not a single-slash path (a host, a scheme, a backslash or a fragment).                                                     |
| `run makes one request`                           | One `run` makes more than one request (a retry inside the adapter), or returns without making one.                                           |

### The model fake

`createModelFake(options?)` returns a scripted `ConnectorFetch` for `run` with synthetic data only. It has the same
`fetch`, `calls`, `variants()`, `script()` and `context()` as the studio fake, plus `request` (the synthetic
`ModelRunRequest` the kit passes, whose instructions and text must never appear in a result) and `expectedOutput`.

The scenarios are `ok` and the codes a run can answer. `invalid_key_format` is not one of them: a run has no answer that
calls a credential malformed.

| Scenario         | Default variants                                                                  |
| ---------------- | --------------------------------------------------------------------------------- |
| `ok`             | A `200` with `{ output }`, an object.                                             |
| `invalid_key`    | Status 401 with no JSON body; status 401 with a JSON body.                        |
| `rate_limited`   | Status 429 with no JSON body; status 429 with a JSON body.                        |
| `unreachable`    | `network`; `redirect`; status 500 with no JSON body; status 503 with a JSON body. |
| `provider_error` | `too_large`.                                                                      |
| `rejected`       | Status 400 with no JSON body; status 400 with a JSON body.                        |
| `timeout`        | `timeout`.                                                                        |
| `invalid_output` | A `200` with no `output`; a `200` whose `output` is text, not an object.          |

An adapter whose provider answers in another shape scripts its own `ok` and `invalid_output` variants and states the
output they stand for:

```ts
const fake = createModelFake({
  answers: { ok: [[{ kind: "ok", status: 200, body: { reply: { label: "synthetic" } } }]] },
  expectedOutput: { label: "synthetic" },
});
```
