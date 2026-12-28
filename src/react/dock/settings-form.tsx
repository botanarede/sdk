import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { ConnectorConfigError, ConnectorConfigErrorCode } from "../../connectors/index.js";
import {
  createDockConfigureFlow,
  type DockConfigureFlow,
  type DockFieldChangeListener,
  type DockSettingsDraft,
  type DockSettingsEvent,
  type DockSettingsField,
  type DockSettingsFormModel,
} from "../../dock/settings-form.js";
import { resolveDockSlots, type DockSlots } from "./slots.js";

export const DOCK_SETTINGS_ERROR_MESSAGES: Record<ConnectorConfigErrorCode, string> = {
  required: "Required",
  invalid_type: "Not a valid value",
  invalid_value: "Not a valid value",
};

export function useDockConfigureFlow(flow: DockConfigureFlow) {
  return useSyncExternalStore(
    (listener) => flow.subscribe(listener),
    () => flow.get(),
    () => flow.get(),
  );
}

/** A configure flow that reports option changes to the latest `onFieldChange` prop. */
export function useDockFlow(onFieldChange: DockFieldChangeListener | undefined, selected?: string): DockConfigureFlow {
  const listener = useRef(onFieldChange);
  useEffect(() => {
    listener.current = onFieldChange;
  });
  const [flow] = useState(() =>
    createDockConfigureFlow({ selected, onFieldChange: (key, value) => listener.current?.(key, value) }),
  );
  return flow;
}

export interface DockSettingsFieldsProps {
  bucket: "settings" | "credentials";
  fields: readonly DockSettingsField[];
  draft: DockSettingsDraft;
  errors: readonly ConnectorConfigError[];
  onValueChange: (key: string, value: string, field: DockSettingsField) => void;
  slots?: DockSlots;
}

function secretDate(updatedAt: string): string {
  return /^\d{4}-\d{2}-\d{2}/.exec(updatedAt)?.[0] ?? updatedAt;
}

/** The controls of one field list. Secret inputs are native so that no slot can show what was typed. */
export function DockSettingsFields({ bucket, fields, draft, errors, onValueChange, slots }: DockSettingsFieldsProps) {
  const { TextInput, Select } = resolveDockSlots(slots);
  const prefix = useId();

  return (
    <>
      {fields.map((field) => {
        const id = `${prefix}${field.key}`;
        const errorId = `${id}-error`;
        const value = Object.hasOwn(draft, field.key) ? draft[field.key] : field.value;
        const error = errors.find((entry) => entry.field === `${bucket}.${field.key}`);
        const change = (next: string) => onValueChange(field.key, next, field);
        const errorProps = {
          "aria-invalid": error ? true : undefined,
          "aria-describedby": error ? errorId : undefined,
        };

        return (
          <div key={field.key} data-dock-part="field" data-field={field.key} data-type={field.type}>
            <label data-dock-part="field-label" htmlFor={id}>
              {field.label}
              {field.required ? <span data-dock-part="field-required"> (required)</span> : null}
            </label>
            {field.options ? (
              <Select
                id={id}
                name={field.key}
                aria-label={field.label}
                {...errorProps}
                value={value}
                options={[{ value: "", label: "Select" }, ...field.options]}
                onValueChange={change}
              />
            ) : field.secret ? (
              <input
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                data-dock-part="secret-input"
                id={id}
                name={field.key}
                value={value}
                aria-label={field.label}
                aria-required={field.required && !field.status?.set}
                {...errorProps}
                onChange={(event) => change(event.target.value)}
              />
            ) : (
              <TextInput
                id={id}
                name={field.key}
                aria-label={field.label}
                {...errorProps}
                value={value}
                onValueChange={change}
              />
            )}
            {field.status ? (
              <p data-dock-part="secret-status" data-set={field.status.set}>
                <span>{field.status.set ? "set" : "not set"}</span>
                {field.status.set && field.status.updatedAt ? (
                  <time dateTime={field.status.updatedAt}> {secretDate(field.status.updatedAt)}</time>
                ) : null}
              </p>
            ) : null}
            {error ? (
              <p data-dock-part="field-error" role="alert" id={errorId}>
                {DOCK_SETTINGS_ERROR_MESSAGES[error.code]}
              </p>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

export interface DockSettingsFormProps {
  model: DockSettingsFormModel;
  onEvent: (event: DockSettingsEvent) => void;
  /** Called when a `select` or `endpoint` field changes, so the host can pass new options for a dependent field. */
  onFieldChange?: DockFieldChangeListener;
  slots?: DockSlots;
  /** Set while the host is saving: the actions are disabled. */
  busy?: boolean;
  ariaLabel?: string;
}

function SettingsForm({
  model,
  onEvent,
  onFieldChange,
  slots,
  busy = false,
  ariaLabel = "Connector settings",
}: DockSettingsFormProps) {
  const { Button } = resolveDockSlots(slots);
  const flow = useDockFlow(onFieldChange);
  const { draft, errors } = useDockConfigureFlow(flow);
  const fieldProps = { draft, errors, slots, onValueChange: flow.setValue };
  const stored = [...model.settings, ...model.credentials].some((field) => field.status?.set);
  useEffect(() => flow.reconcile(model), [flow, model]);

  return (
    <form
      data-dock-part="settings-form"
      aria-label={ariaLabel}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        const submit = flow.submit(model);
        if (submit) onEvent(submit);
      }}
    >
      <DockSettingsFields bucket="settings" fields={model.settings} {...fieldProps} />
      <DockSettingsFields bucket="credentials" fields={model.credentials} {...fieldProps} />
      <Button type="submit" data-variant="primary" disabled={busy}>
        Save
      </Button>
      {stored ? (
        <Button
          type="button"
          disabled={busy}
          onClick={() => onEvent({ type: "credentials.remove", integration: model.integration })}
        >
          Remove credentials
        </Button>
      ) : null}
    </form>
  );
}

/**
 * All fields of one connector with a save action. Typed secrets live in memory until they are handed to `onEvent`;
 * the form makes no request and writes no storage.
 */
export function DockSettingsForm(props: DockSettingsFormProps) {
  // Another connector starts from an empty draft.
  return <SettingsForm key={`${props.model.integration}/${props.model.adapterId}`} {...props} />;
}
