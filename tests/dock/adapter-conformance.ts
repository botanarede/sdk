import { describe, expect, it, vi } from "vitest";
import type { DockDataSourcePort, DockTrace, DockUnit } from "../../src/dock/index.js";

export interface DockAdapterMount {
  readonly container: HTMLElement;
  settle(): Promise<void>;
  click(selector: string): Promise<void>;
  type(selector: string, text: string): Promise<void>;
  keyDown(
    selector: string,
    key: string,
    init?: { altKey?: boolean; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean },
  ): Promise<void>;
  unmount(): void;
}

export interface DockAdapterConfigField {
  label: string;
  value: string;
}

/**
 * Adapter-neutral harness. A future adapter implements these methods with its own renderer;
 * the suite only uses the public data-dock-part boundary.
 */
export interface DockAdapterHarness {
  /** Adapter slot components that render data-slot-probe markers. */
  readonly slotProbes?: unknown;
  renderUnitPicker(props: {
    units: readonly DockUnit[];
    selectedUnitId?: string;
    onSelect?: (unitId: string) => void;
    slots?: unknown;
  }): DockAdapterMount;
  renderSession(props: {
    dataSource: DockDataSourcePort;
    unitId: string;
    sessionId: string;
    badge?: string;
    slots?: unknown;
  }): DockAdapterMount;
  renderTrace(props: { trace: DockTrace | null }): DockAdapterMount;
  renderConfigView(props: {
    identity?: readonly DockAdapterConfigField[];
    model?: readonly DockAdapterConfigField[];
    context?: readonly DockAdapterConfigField[];
    tools?: readonly DockAdapterConfigField[];
    behaviour?: readonly DockAdapterConfigField[];
  }): DockAdapterMount;
}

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
  reply: { text: "raw text that belongs to the session only" },
};

function query(container: HTMLElement, selector: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

function queryAll(container: HTMLElement, selector: string): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(selector)];
}

function demoSource(): DockDataSourcePort {
  return {
    async listUnits() {
      return { kind: "ok", units: [...UNITS] };
    },
    async run() {
      return { kind: "ok", trace: TRACE };
    },
  };
}

export function describeDockAdapterConformance(name: string, harness: DockAdapterHarness): void {
  describe(`dock adapter conformance: ${name}`, () => {
    it("renders units with kind, status and selected state", async () => {
      const onSelect = vi.fn();
      const mount = harness.renderUnitPicker({ units: UNITS, selectedUnitId: "unit-b", onSelect });
      try {
        const picker = query(mount.container, '[data-dock-part="unit-picker"]');
        expect(picker.getAttribute("role")).toBe("group");
        expect(queryAll(mount.container, '[data-dock-part="unit"]')).toHaveLength(3);
        expect(
          query(mount.container, '[data-dock-part="unit"][data-unit-id="unit-c"]').getAttribute("data-status"),
        ).toBe("unavailable");
        expect(
          query(mount.container, '[data-dock-part="unit"][data-unit-id="unit-b"]').getAttribute("data-selected"),
        ).toBe("true");
        const selectedButton = query(mount.container, '[data-dock-part="unit"][data-unit-id="unit-b"] button');
        expect(selectedButton.getAttribute("aria-pressed")).toBe("true");

        await mount.click('[data-dock-part="unit"][data-unit-id="unit-c"] button');
        expect(onSelect).toHaveBeenCalledWith("unit-c");
      } finally {
        mount.unmount();
      }
    });

    it("moves unit focus with arrow and boundary keys", async () => {
      const mount = harness.renderUnitPicker({ units: UNITS });
      try {
        const selector = '[data-dock-part="unit"][data-unit-id="unit-a"] button';
        await mount.keyDown(selector, "ArrowDown");
        expect(document.activeElement).toBe(
          query(mount.container, '[data-dock-part="unit"][data-unit-id="unit-b"] button'),
        );
        await mount.keyDown('[data-dock-part="unit"][data-unit-id="unit-b"] button', "End");
        expect(document.activeElement).toBe(
          query(mount.container, '[data-dock-part="unit"][data-unit-id="unit-c"] button'),
        );
        await mount.keyDown('[data-dock-part="unit"][data-unit-id="unit-c"] button', "Home");
        expect(document.activeElement).toBe(query(mount.container, selector));
      } finally {
        mount.unmount();
      }
    });

    it("renders the demo badge, sends with Enter and appends the reply", async () => {
      const mount = harness.renderSession({
        dataSource: demoSource(),
        unitId: "unit-a",
        sessionId: SESSION_ID,
        badge: "Demo: no model, channel or backend",
      });
      try {
        expect(query(mount.container, '[data-dock-part="session-badge"]').textContent).toBe(
          "Demo: no model, channel or backend",
        );
        await mount.type('[data-dock-part="composer"] textarea', "hello");
        await mount.keyDown('[data-dock-part="composer"] textarea', "Enter");
        await mount.settle();

        const messages = queryAll(mount.container, '[data-dock-part="message"]');
        expect(messages).toHaveLength(2);
        expect(messages[0]?.getAttribute("data-role")).toBe("user");
        expect(messages[0]?.textContent).toBe("hello");
        expect(messages[1]?.getAttribute("data-role")).toBe("assistant");
        expect(messages[1]?.textContent).toBe(TRACE.reply.text);
      } finally {
        mount.unmount();
      }
    });

    it("does not send on Shift+Enter", async () => {
      const mount = harness.renderSession({
        dataSource: demoSource(),
        unitId: "unit-a",
        sessionId: SESSION_ID,
      });
      try {
        await mount.type('[data-dock-part="composer"] textarea', "hello");
        await mount.keyDown('[data-dock-part="composer"] textarea', "Enter", { shiftKey: true });
        await mount.settle();
        expect(queryAll(mount.container, '[data-dock-part="message"]')).toHaveLength(0);
      } finally {
        mount.unmount();
      }
    });

    it("shows the honest not_configured state", async () => {
      const source: DockDataSourcePort = {
        async listUnits() {
          return { kind: "ok", units: [...UNITS] };
        },
        async run() {
          return { kind: "error", code: "not_configured" };
        },
      };
      const mount = harness.renderSession({ dataSource: source, unitId: "unit-a", sessionId: SESSION_ID });
      try {
        await mount.type('[data-dock-part="composer"] textarea', "hello");
        await mount.click('[data-dock-part="composer"] button');
        await mount.settle();
        expect(query(mount.container, '[data-dock-part="session-error"]').textContent).toBe(
          "No test target configured",
        );
      } finally {
        mount.unmount();
      }
    });

    it("renders the trace path, intent, tools, latency, fallback and log", () => {
      const mount = harness.renderTrace({ trace: TRACE });
      try {
        const trace = query(mount.container, '[data-dock-part="trace"]');
        expect(trace.getAttribute("aria-live")).toBe("polite");
        expect(queryAll(mount.container, '[data-dock-part="trace-step"]')).toHaveLength(TRACE.steps.length);
        expect(query(mount.container, '[data-dock-part="trace-intent"]').textContent).toBe("schedule");
        expect(query(mount.container, '[data-dock-part="trace-confidence"]').textContent).toBe("0.9");
        expect(query(mount.container, '[data-dock-part="trace-latency-total"]').textContent).toBe("40 ms");
        expect(query(mount.container, '[data-dock-part="trace-latency-model"]').textContent).toBe("12 ms");
        expect(query(mount.container, '[data-dock-part="trace-fallback"]').textContent).toBe("No fallback");
        expect(queryAll(mount.container, '[data-dock-part="trace-log-entry"]')).toHaveLength(TRACE.steps.length);
        const capabilityEntry = query(
          mount.container,
          '[data-dock-part="trace-log-entry"][data-capability="schedule.read"]',
        );
        expect(query(capabilityEntry, '[data-dock-part="log-capability"]').textContent).toBe("schedule.read");
        expect(query(capabilityEntry, '[data-dock-part="log-outcome"]').textContent).toBe("ok");
        expect(query(capabilityEntry, '[data-dock-part="log-duration"]').textContent).toBe("20 ms");
        expect(mount.container.textContent).not.toContain(TRACE.reply.text);
      } finally {
        mount.unmount();
      }
    });

    it("marks a fallback trace and renders the empty state", () => {
      const fallback = harness.renderTrace({ trace: { ...TRACE, fallback: true } });
      try {
        expect(query(fallback.container, '[data-dock-part="trace-fallback"]').textContent).toBe("Fallback used");
      } finally {
        fallback.unmount();
      }

      const empty = harness.renderTrace({ trace: null });
      try {
        expect(query(empty.container, '[data-dock-part="trace-empty"]').textContent).toBe("No trace yet");
        expect(query(empty.container, '[data-dock-part="trace"]').getAttribute("aria-live")).toBe("polite");
      } finally {
        empty.unmount();
      }
    });

    it("renders the five read-only config sections without controls", () => {
      const mount = harness.renderConfigView({
        identity: [{ label: "Unit", value: "unit-a" }],
        model: [{ label: "Model", value: "model-a" }],
        context: [{ label: "Locale", value: "en" }],
        tools: [{ label: "schedule.read", value: "ok" }],
        behaviour: [{ label: "Mode", value: "demo" }],
      });
      try {
        const sections = queryAll(mount.container, '[data-dock-part="config-section"]');
        expect(sections.map((section) => section.getAttribute("data-section"))).toEqual([
          "identity",
          "model",
          "context",
          "tools",
          "behaviour",
        ]);
        expect(query(mount.container, '[data-dock-part="config"]').getAttribute("data-readonly")).toBe("true");
        expect(mount.container.querySelector("input, textarea, select, button")).toBeNull();
        expect(mount.container.textContent).toContain("unit-a");
        expect(mount.container.textContent).toContain("model-a");
      } finally {
        mount.unmount();
      }
    });

    it("uses the adapter slots for interactive controls", () => {
      if (!harness.slotProbes) return;
      const session = harness.renderSession({
        dataSource: demoSource(),
        unitId: "unit-a",
        sessionId: SESSION_ID,
        slots: harness.slotProbes,
      });
      try {
        expect(session.container.querySelector('[data-slot-probe="textarea"]')).not.toBeNull();
        expect(session.container.querySelector('[data-slot-probe="button"]')).not.toBeNull();
      } finally {
        session.unmount();
      }

      const picker = harness.renderUnitPicker({ units: UNITS, slots: harness.slotProbes });
      try {
        expect(picker.container.querySelector('[data-slot-probe="button"]')).not.toBeNull();
      } finally {
        picker.unmount();
      }
    });
  });
}
