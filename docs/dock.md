# Dock: connector settings

`@botanarede/sdk/dock` (framework-free) and `@botanarede/sdk/react/dock` hold a settings form for a connector and a
configure flow with the steps Connector, Settings, Credentials and Test. They render what the host passes as data and
hand events back to the host. They make no request, write no storage and decide nothing: the host's server checks every
value again and chooses what runs.

## What the host passes

Each entry of the connector list is a `DockConnector`, all plain data:

| Field                  | Meaning                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `integration`, `label` | The integration's id and the name shown.                                              |
| `adapterId`, `fields`  | The adapter and the `settings` and `credentials` field lists of its manifest.         |
| `values`               | Stored non-secret values by field key.                                                |
| `endpointOptions`      | The allowed endpoints (`{ id, label }`) of each `endpoint` field, by field key.       |
| `secrets`              | `{ set, updatedAt }` of each stored secret, by field key. Never the secret or a part. |
| `lastTest`             | `{ ok, message }` of the last test, worded by the host.                               |

An `endpoint` field is a choice among the supplied ids, with no free text input. Every `secret` field and every field of
`credentials` is write-only: it is never prefilled and shows `set` or `not set` and the date.

## What the host receives

`onEvent` receives a `DockSettingsEvent`:

- `settings.submit` with `integration`, `adapterId`, `settings` and `credentials`. `credentials` holds only the secrets
  the user typed. An absent secret means "keep the stored one". The form drops typed secrets as soon as it hands them
  over.
- `settings.test` with `integration`.
- `credentials.remove` with `integration`. The host asks for confirmation before it removes anything.

The draft is checked with `parseConnectorConfig()` from `@botanarede/sdk/connectors` for shape only.

## React

```tsx
import { DockShell, DockConfigure } from "@botanarede/sdk/react/dock";

<DockShell store={store}>
  <DockConfigure connectors={connectors} busy={saving} onEvent={handle} />
</DockShell>;
```

`connectors` with one entry starts with it chosen. `renderTestPanel(connector)` adds host content to the Test step, for
example the input a test message needs. `DockSettingsForm` renders all fields of one model
(`createDockSettingsForm(connector)`) without the steps.

Controls use the dock's `slots`, except secret inputs: those are native `<input type="password">` elements, styled
through `data-dock-part="secret-input"`, so that no slot can show what was typed.

## Without React

`createDockSettingsForm()` returns the form model, `toDockSettingsSubmit(model, draft)` returns the submit event or
the errors (a field and a code, never a value), and `createDockConfigureFlow()` holds the step, the chosen connector and
the draft for another adapter to bind.
