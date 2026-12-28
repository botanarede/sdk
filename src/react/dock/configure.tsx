import { useEffect, useRef, type ReactNode } from "react";
import {
  createDockSettingsForm,
  DOCK_CONFIGURE_STEPS,
  type DockConfigureStep,
  type DockConnector,
  type DockFieldChangeListener,
  type DockSettingsEvent,
} from "../../dock/settings-form.js";
import { DockSettingsFields, useDockConfigureFlow, useDockFlow } from "./settings-form.js";
import { resolveDockSlots, type DockSlots } from "./slots.js";

export const DOCK_CONFIGURE_STEP_LABELS: Record<DockConfigureStep, string> = {
  connector: "Connector",
  settings: "Settings",
  credentials: "Credentials",
  test: "Test",
};

export interface DockConfigureProps {
  connectors: readonly DockConnector[];
  onEvent: (event: DockSettingsEvent) => void;
  /** Called when a `select` or `endpoint` field changes, so the host can pass new options for a dependent field. */
  onFieldChange?: DockFieldChangeListener;
  slots?: DockSlots;
  /** Set while the host is saving or testing: the actions are disabled. */
  busy?: boolean;
  /** Host content of the Test step, for what only one kind of connector needs. */
  renderTestPanel?: (connector: DockConnector) => ReactNode;
  ariaLabel?: string;
}

function connectorKey(connector: DockConnector): string {
  return `${connector.integration}/${connector.adapterId}`;
}

/** The steps Connector, Settings, Credentials and Test over the framework-free configure flow. */
export function DockConfigure({
  connectors,
  onEvent,
  onFieldChange,
  slots,
  busy = false,
  renderTestPanel,
  ariaLabel = "Configure",
}: DockConfigureProps) {
  const { Button } = resolveDockSlots(slots);
  const flow = useDockFlow(onFieldChange, connectors.length === 1 ? connectorKey(connectors[0]) : undefined);
  const state = useDockConfigureFlow(flow);
  const connector = connectors.find((candidate) => connectorKey(candidate) === state.selected);
  const model = connector ? createDockSettingsForm(connector) : null;
  const step = model ? state.step : "connector";
  const stored = model ? [...model.settings, ...model.credentials].some((field) => field.status?.set) : false;
  useEffect(() => {
    if (model) flow.reconcile(model);
  });
  const fieldProps = { draft: state.draft, errors: state.errors, slots, onValueChange: flow.setValue };

  // A step change moves focus to its heading, so a keyboard user is not left on a control that is gone.
  const heading = useRef<HTMLHeadingElement | null>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    heading.current?.focus();
  }, [step]);

  const move = (target: DockConfigureStep, label: string, disabled = false) => (
    <Button type="button" disabled={disabled} onClick={() => flow.goTo(target)}>
      {label}
    </Button>
  );

  return (
    <section data-dock-part="configure" aria-label={ariaLabel} aria-busy={busy}>
      <ol data-dock-part="configure-steps">
        {DOCK_CONFIGURE_STEPS.map((name) => (
          <li key={name} data-dock-part="configure-step" data-step={name} data-current={name === step}>
            <button
              type="button"
              aria-current={name === step ? "step" : undefined}
              disabled={name !== "connector" && !model}
              onClick={() => flow.goTo(name)}
            >
              {DOCK_CONFIGURE_STEP_LABELS[name]}
            </button>
          </li>
        ))}
      </ol>
      <h3 data-dock-part="configure-title" ref={heading} tabIndex={-1}>
        {DOCK_CONFIGURE_STEP_LABELS[step]}
        {connector && step !== "connector" ? `: ${connector.label}` : null}
      </h3>

      {step === "connector" ? (
        <div key={step} data-dock-part="configure-panel">
          {connectors.length === 0 ? <p data-dock-part="configure-empty">No connector available</p> : null}
          <ul data-dock-part="connector-list">
            {connectors.map((candidate) => (
              <li key={connectorKey(candidate)} data-dock-part="connector" data-integration={candidate.integration}>
                <Button
                  aria-pressed={candidate === connector}
                  onClick={() => flow.select(connectorKey(candidate))}
                >{`${candidate.label} (${candidate.adapterId})`}</Button>
              </li>
            ))}
          </ul>
          {move("settings", "Next", !model)}
        </div>
      ) : null}

      {step === "settings" && model ? (
        <form
          key={step}
          data-dock-part="configure-panel"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            flow.goTo("credentials");
          }}
        >
          <DockSettingsFields bucket="settings" fields={model.settings} {...fieldProps} />
          {model.settings.length === 0 ? <p data-dock-part="configure-empty">No settings to set</p> : null}
          {move("connector", "Back")}
          <Button type="submit">Next</Button>
        </form>
      ) : null}

      {step === "credentials" && model ? (
        <form
          key={step}
          data-dock-part="configure-panel"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (busy) return;
            const submit = flow.submit(model);
            if (submit) onEvent(submit);
          }}
        >
          <DockSettingsFields bucket="credentials" fields={model.credentials} {...fieldProps} />
          {model.credentials.length === 0 ? <p data-dock-part="configure-empty">No credentials needed</p> : null}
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
          {move("settings", "Back")}
          {move("test", "Next")}
        </form>
      ) : null}

      {step === "test" && connector ? (
        <div key={step} data-dock-part="configure-panel">
          <Button
            data-variant="primary"
            disabled={busy}
            onClick={() => onEvent({ type: "settings.test", integration: connector.integration })}
          >
            Test
          </Button>
          <p
            data-dock-part="test-result"
            role="status"
            data-ok={connector.lastTest ? connector.lastTest.ok : undefined}
          >
            {connector.lastTest ? connector.lastTest.message : "Not tested yet"}
          </p>
          {renderTestPanel?.(connector)}
          {move("credentials", "Back")}
        </div>
      ) : null}
    </section>
  );
}
