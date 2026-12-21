// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { createDemoDockDataSource, type DockTrace, type DockUnit } from "../../src/dock/index.js";
import {
  DockConfigView,
  DockSession,
  DockTrace as DockTracePane,
  DockUnitPicker,
  type DockSlots,
} from "../../src/dock/react/index.js";
import {
  describeDockAdapterConformance,
  type DockAdapterHarness,
  type DockAdapterMount,
} from "./adapter-conformance.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";

const UNITS: readonly DockUnit[] = [
  { id: "unit-a", label: "Alpha", kind: "agent", status: "ready" },
  { id: "unit-b", label: "Beta", kind: "chatbot", status: "not_configured" },
  { id: "unit-c", label: "Gamma", kind: "model", status: "unavailable" },
];

const TRACE: DockTrace = {
  steps: [
    { state: "received", outcome: "ok", ms: 1 },
    { state: "extract", outcome: "ok", ms: 12 },
    { state: "route", outcome: "ok", ms: 2 },
    { state: "public_read", capability: "schedule.read", outcome: "ok", ms: 20 },
    { state: "reply", outcome: "ok", ms: 5 },
  ],
  intent: { name: "schedule", confidence: 0.9 },
  latencyMs: { total: 40, model: 12 },
  fallback: false,
  reply: { text: "Synthetic reply" },
};

function mountElement(element: ReactElement): DockAdapterMount {
  const view = render(element);
  const container = view.container;

  function find(selector: string): HTMLElement {
    const target = container.querySelector<HTMLElement>(selector);
    if (!target) throw new Error(`Missing element: ${selector}`);
    return target;
  }

  return {
    container,
    async settle() {
      await act(async () => {
        await Promise.resolve();
      });
    },
    async click(selector) {
      const target = find(selector);
      await act(async () => {
        fireEvent.click(target);
        await Promise.resolve();
      });
    },
    async type(selector, text) {
      const target = find(selector);
      await act(async () => {
        fireEvent.input(target, { target: { value: text } });
        await Promise.resolve();
      });
    },
    async keyDown(selector, key, init) {
      const target = find(selector);
      target.focus();
      await act(async () => {
        fireEvent.keyDown(target, { key, ...init });
        await Promise.resolve();
      });
    },
    unmount() {
      view.unmount();
    },
  };
}

const probeSlots: DockSlots = {
  Button: (props: any) => (
    <button
      type={props.type ?? "button"}
      data-slot-probe="button"
      aria-label={props["aria-label"]}
      aria-pressed={props["aria-pressed"]}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  ),
  TextArea: (props: any) => (
    <textarea
      data-slot-probe="textarea"
      value={props.value}
      rows={props.rows}
      disabled={props.disabled}
      aria-label={props["aria-label"]}
      onChange={(event) => props.onValueChange(event.target.value)}
      onKeyDown={props.onKeyDown}
    />
  ),
};

const harness: DockAdapterHarness = {
  slotProbes: probeSlots,
  renderUnitPicker(props) {
    return mountElement(
      <DockUnitPicker
        units={props.units}
        selectedUnitId={props.selectedUnitId}
        onSelect={props.onSelect}
        slots={props.slots as DockSlots | undefined}
      />,
    );
  },
  renderSession(props) {
    return mountElement(
      <DockSession
        dataSource={props.dataSource}
        unitId={props.unitId}
        sessionId={props.sessionId}
        badge={props.badge}
        slots={props.slots as DockSlots | undefined}
      />,
    );
  },
  renderTrace(props) {
    return mountElement(<DockTracePane trace={props.trace} />);
  },
  renderConfigView(props) {
    return mountElement(
      <DockConfigView
        identity={props.identity}
        model={props.model}
        context={props.context}
        tools={props.tools}
        behaviour={props.behaviour}
      />,
    );
  },
};

afterEach(cleanup);

describeDockAdapterConformance("react", harness);

describe("T4 panes", () => {
  it("renders every pane through react-dom/server without a style literal", () => {
    const panes: ReactElement[] = [
      <DockUnitPicker key="units" units={UNITS} selectedUnitId="unit-a" />,
      <DockSession key="session" dataSource={createDemoDockDataSource()} unitId="unit-a" sessionId={SESSION_ID} />,
      <DockTracePane key="trace" trace={TRACE} />,
      <DockConfigView key="config" identity={[{ label: "Unit", value: "unit-a" }]} />,
    ];

    for (const pane of panes) {
      const html = renderToStaticMarkup(pane);
      expect(html).toContain("data-dock-part");
      expect(html).not.toContain("style=");
      expect(html).not.toContain("<style");
      expect(html).not.toContain("<script>");
    }
  });

  it("escapes text in every pane", () => {
    const html = renderToStaticMarkup(
      <DockUnitPicker units={[{ ...UNITS[0]!, label: '<script>alert("x")</script>' }]} />,
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
