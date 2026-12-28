/**
 * Framework-free connector settings form: the form model, the typed events it hands to its host and the state of the
 * configure flow. Everything here is presentation: it makes no network call, writes no storage, and its validation
 * only checks shape. The host's server decides what is accepted and what runs.
 */
import type { ConnectorConfigError, ConnectorField, ConnectorFieldType } from "../connectors/fields.js";
import { parseConnectorConfig } from "../connectors/manifest.js";

/** One endpoint the host allows. `id` is a short neutral id, never a URL. */
export interface DockEndpointOption {
  readonly id: string;
  readonly label: string;
}

/** What the host knows about a stored secret. It never carries the secret or any part of it. */
export interface DockSecretStatus {
  readonly set: boolean;
  /** When the secret was saved, as the host supplies it. */
  readonly updatedAt?: string;
}

export interface DockSettingsFormInput {
  readonly integration: string;
  readonly adapterId: string;
  /** The adapter manifest's field lists. */
  readonly fields: { readonly settings: readonly ConnectorField[]; readonly credentials: readonly ConnectorField[] };
  /** Stored non-secret values by field key. Values of secret fields are ignored. */
  readonly values?: Readonly<Record<string, unknown>>;
  /** The allowed endpoints of each `endpoint` field, by field key. */
  readonly endpointOptions?: Readonly<Record<string, readonly DockEndpointOption[]>>;
  /** The stored status of each secret field, by field key. */
  readonly secrets?: Readonly<Record<string, DockSecretStatus>>;
}

/** The outcome of the last test, worded by the host. */
export interface DockSettingsTestResult {
  readonly ok: boolean;
  readonly message: string;
}

/** One entry of the connector list of the configure flow. */
export interface DockConnector extends DockSettingsFormInput {
  readonly label: string;
  readonly lastTest?: DockSettingsTestResult;
}

export interface DockSettingsFieldOption {
  readonly value: string;
  readonly label: string;
}

export interface DockSettingsField {
  readonly key: string;
  readonly label: string;
  readonly type: ConnectorFieldType;
  readonly required: boolean;
  /** Write-only: every `secret` field and every field of the credentials list. Never prefilled. */
  readonly secret: boolean;
  /** The stored value to start from; always `""` for a secret field. */
  readonly value: string;
  /** The choices of a `select` or `endpoint` field. */
  readonly options?: readonly DockSettingsFieldOption[];
  /** Present for a secret field. */
  readonly status?: DockSecretStatus;
}

export interface DockSettingsFormModel {
  readonly integration: string;
  readonly adapterId: string;
  readonly settings: readonly DockSettingsField[];
  readonly credentials: readonly DockSettingsField[];
}

/** What the user typed or chose, by field key. A missing key keeps the model's value. */
export type DockSettingsDraft = Readonly<Record<string, string>>;

export interface DockSettingsSubmitEvent {
  readonly type: "settings.submit";
  readonly integration: string;
  readonly adapterId: string;
  readonly settings: Readonly<Record<string, unknown>>;
  /** Only the secrets the user typed; an untouched secret field is absent. */
  readonly credentials: Readonly<Record<string, unknown>>;
}

export type DockSettingsEvent =
  | DockSettingsSubmitEvent
  | { readonly type: "settings.test"; readonly integration: string }
  | { readonly type: "credentials.remove"; readonly integration: string };

export type DockSettingsSubmitResult =
  | { readonly ok: true; readonly event: DockSettingsSubmitEvent }
  | { readonly ok: false; readonly errors: readonly ConnectorConfigError[] };

function toFormField(
  field: ConnectorField,
  bucket: "settings" | "credentials",
  input: DockSettingsFormInput,
): DockSettingsField {
  const secret = bucket === "credentials" || field.type === "secret";
  const options =
    field.type === "select"
      ? (field.options ?? []).map((option) => ({ value: option, label: option }))
      : field.type === "endpoint"
        ? (input.endpointOptions?.[field.key] ?? []).map(({ id, label }) => ({ value: id, label }))
        : undefined;

  let value = "";
  const stored = secret ? undefined : input.values?.[field.key];
  if (typeof stored === "string" || typeof stored === "number") value = String(stored);
  if (options && !options.some((option) => option.value === value)) value = "";

  return {
    key: field.key,
    label: field.label,
    type: field.type,
    required: field.required,
    secret,
    value,
    ...(options ? { options } : {}),
    ...(secret ? { status: input.secrets?.[field.key] ?? { set: false } } : {}),
  };
}

export function createDockSettingsForm(input: DockSettingsFormInput): DockSettingsFormModel {
  return {
    integration: input.integration,
    adapterId: input.adapterId,
    settings: input.fields.settings.map((field) => toFormField(field, "settings", input)),
    credentials: input.fields.credentials.map((field) => toFormField(field, "credentials", input)),
  };
}

function connectorField(field: DockSettingsField): ConnectorField {
  return {
    key: field.key,
    label: field.label,
    type: field.type,
    // A stored secret satisfies a required field: the host keeps it when the field is absent.
    required: field.required && !field.status?.set,
    ...(field.type === "select" ? { options: field.options?.map((option) => option.value) } : {}),
  };
}

function rawValue(field: DockSettingsField, draft: DockSettingsDraft): unknown {
  const text = Object.hasOwn(draft, field.key) ? draft[field.key] : field.value;
  if (field.type !== "integer") return text;
  if (text.trim() === "") return "";
  const number = Number(text);
  return Number.isNaN(number) ? text : number;
}

/**
 * Builds the submit event from the draft. The shape is checked with `parseConnectorConfig()`, and an endpoint must be
 * one of the supplied options. Errors name a field and a code and never carry a value.
 */
export function toDockSettingsSubmit(model: DockSettingsFormModel, draft: DockSettingsDraft): DockSettingsSubmitResult {
  const values = (fields: readonly DockSettingsField[]) =>
    Object.fromEntries(fields.map((field) => [field.key, rawValue(field, draft)]));
  const parsed = parseConnectorConfig(
    { settings: model.settings.map(connectorField), credentials: model.credentials.map(connectorField) },
    { settings: values(model.settings), credentials: values(model.credentials) },
  );
  const errors = parsed.ok ? [] : [...parsed.errors];

  for (const bucket of ["settings", "credentials"] as const) {
    for (const field of model[bucket]) {
      if (field.type !== "endpoint") continue;
      const value = rawValue(field, draft);
      const name = `${bucket}.${field.key}`;
      const offered = value === "" || field.options?.some((option) => option.value === value);
      if (!offered && !errors.some((error) => error.field === name)) {
        errors.push({ field: name, code: "invalid_value" });
      }
    }
  }

  if (!parsed.ok || errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    event: {
      type: "settings.submit",
      integration: model.integration,
      adapterId: model.adapterId,
      settings: { ...parsed.settings },
      credentials: { ...parsed.credentials },
    },
  };
}

export const DOCK_CONFIGURE_STEPS = ["connector", "settings", "credentials", "test"] as const;
export type DockConfigureStep = (typeof DOCK_CONFIGURE_STEPS)[number];

export interface DockConfigureState {
  readonly step: DockConfigureStep;
  /** The key of the chosen connector, or `null` before one is chosen. */
  readonly selected: string | null;
  readonly draft: DockSettingsDraft;
  readonly errors: readonly ConnectorConfigError[];
}

export interface DockConfigureFlow {
  get(): DockConfigureState;
  subscribe(listener: (state: DockConfigureState) => void): () => void;
  /** Choosing another connector drops the draft, typed secrets included. */
  select(selected: string): void;
  /** Every step after `connector` needs a chosen connector. */
  goTo(step: DockConfigureStep): void;
  /** Pass the built `field` to have `onFieldChange` called for a change of an option field. */
  setValue(key: string, value: string, field?: DockSettingsField): void;
  /**
   * Call after the host supplies a new model: clears each typed or chosen value that is no longer among the options of
   * its field. Clearing is not reported through `onFieldChange`.
   */
  reconcile(model: DockSettingsFormModel): void;
  /**
   * Returns the event to hand to the host and drops the typed secrets, or `null` after recording the errors and
   * moving to the first step that has one.
   */
  submit(model: DockSettingsFormModel): DockSettingsSubmitEvent | null;
}

/** Called with the new value of a `select` or `endpoint` field. Never called for a write-only field. */
export type DockFieldChangeListener = (fieldKey: string, value: string) => void;

export function createDockConfigureFlow(
  initial: { readonly selected?: string; readonly onFieldChange?: DockFieldChangeListener } = {},
): DockConfigureFlow {
  let state: DockConfigureState = { step: "connector", selected: initial.selected ?? null, draft: {}, errors: [] };
  const listeners = new Set<(state: DockConfigureState) => void>();

  function emit(next: Partial<DockConfigureState>): void {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener(state);
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    select(selected) {
      if (selected !== state.selected) emit({ selected, draft: {}, errors: [] });
    },
    goTo(step) {
      if (step !== state.step && (step === "connector" || state.selected !== null)) emit({ step });
    },
    setValue(key, value, field) {
      const changed =
        field?.options !== undefined &&
        !field.secret &&
        value !== (Object.hasOwn(state.draft, key) ? state.draft[key] : field.value);
      emit({
        draft: { ...state.draft, [key]: value },
        errors: state.errors.filter((error) => !error.field.endsWith(`.${key}`)),
      });
      if (changed) initial.onFieldChange?.(key, value);
    },
    reconcile(model) {
      const stale = [...model.settings, ...model.credentials].filter((field) => {
        if (!field.options || field.secret || !Object.hasOwn(state.draft, field.key)) return false;
        const value = state.draft[field.key];
        return value !== "" && !field.options.some((option) => option.value === value);
      });
      if (stale.length === 0) return;
      const cleared = new Set(stale.map((field) => field.key));
      emit({
        draft: { ...state.draft, ...Object.fromEntries(stale.map((field) => [field.key, ""])) },
        errors: state.errors.filter((error) => !cleared.has(error.field.slice(error.field.indexOf(".") + 1))),
      });
    },
    submit(model) {
      const result = toDockSettingsSubmit(model, state.draft);
      if (!result.ok) {
        const inSettings = result.errors.some((error) => error.field.startsWith("settings."));
        emit({ errors: result.errors, step: inSettings ? "settings" : "credentials" });
        return null;
      }
      const secrets = new Set(
        [...model.settings, ...model.credentials].filter((field) => field.secret).map((field) => field.key),
      );
      emit({
        draft: Object.fromEntries(Object.entries(state.draft).filter(([key]) => !secrets.has(key))),
        errors: [],
      });
      return result.event;
    },
  };
}
