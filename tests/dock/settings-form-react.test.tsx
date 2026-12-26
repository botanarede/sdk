// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDockSettingsForm, type DockConnector, type DockSettingsEvent } from "../../src/dock/index.js";
import { DockConfigure, DockSettingsForm } from "../../src/react/dock/index.js";

const STUDIO: DockConnector = {
  integration: "studio",
  adapterId: "example-studio",
  label: "Studio",
  fields: {
    settings: [{ key: "endpoint", label: "Endpoint", type: "endpoint", required: true }],
    credentials: [
      { key: "publicKey", label: "Public key", type: "secret", required: true },
      { key: "privateKey", label: "Private key", type: "secret", required: true },
    ],
  },
  endpointOptions: { endpoint: [{ id: "primary", label: "Primary" }] },
};

const MESSAGING: DockConnector = {
  integration: "messaging",
  adapterId: "example-messaging",
  label: "Messaging",
  fields: { settings: [], credentials: [{ key: "token", label: "Token", type: "secret", required: true }] },
};

const STORED: DockConnector = {
  ...STUDIO,
  values: { endpoint: "primary" },
  secrets: {
    publicKey: { set: true, updatedAt: "2026-01-02T10:00:00.000Z" },
    privateKey: { set: true, updatedAt: "2026-01-02T10:00:00.000Z" },
  },
  lastTest: { ok: true, message: "Connection works" },
};

const forbidden = () => {
  throw new Error("the form must not use the network or storage");
};
const storage = { getItem: forbidden, setItem: forbidden, removeItem: forbidden, clear: forbidden };

beforeEach(() => {
  for (const name of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource"]) vi.stubGlobal(name, forbidden);
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", storage);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const input = (label: string) => screen.getByLabelText(label, { selector: "input, select" }) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
const title = () => screen.getByRole("heading", { level: 3 }).textContent;

describe("DockSettingsForm", () => {
  it("renders each field by type and offers only the supplied endpoints", () => {
    render(<DockSettingsForm model={createDockSettingsForm(STORED)} onEvent={vi.fn()} />);

    expect(input("Endpoint").tagName).toBe("SELECT");
    expect([...(input("Endpoint") as unknown as HTMLSelectElement).options].map((option) => option.value)).toEqual([
      "",
      "primary",
    ]);
    expect(input("Public key").type).toBe("password");
    expect(input("Public key").getAttribute("autocomplete")).toBe("new-password");
    expect(input("Public key").value).toBe("");
    expect(screen.getAllByText("set")).toHaveLength(2);
    expect(screen.getAllByText("2026-01-02")).toHaveLength(2);
  });

  it("emits the typed secrets once and clears them", () => {
    const events: DockSettingsEvent[] = [];
    render(<DockSettingsForm model={createDockSettingsForm(STORED)} onEvent={(event) => events.push(event)} />);

    type("Public key", "pk-new");
    fireEvent.click(button("Save"));
    expect(events).toEqual([
      expect.objectContaining({ type: "settings.submit", credentials: { publicKey: "pk-new" } }),
    ]);
    expect(input("Public key").value).toBe("");

    fireEvent.click(button("Remove credentials"));
    expect(events[1]).toEqual({ type: "credentials.remove", integration: "studio" });
  });

  it("shows the errors and emits nothing", () => {
    const onEvent = vi.fn();
    render(<DockSettingsForm model={createDockSettingsForm(STUDIO)} onEvent={onEvent} />);

    fireEvent.click(button("Save"));
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual([
      "Required",
      "Required",
      "Required",
    ]);
    expect(screen.getAllByText("not set")).toHaveLength(2);
    expect(onEvent).not.toHaveBeenCalled();
  });
});

describe("DockConfigure", () => {
  it("runs Connector, Settings, Credentials and Test in order", () => {
    const events: DockSettingsEvent[] = [];
    const onEvent = (event: DockSettingsEvent) => events.push(event);
    const view = render(<DockConfigure connectors={[STUDIO, MESSAGING]} onEvent={onEvent} />);

    expect((button("Next") as HTMLButtonElement).disabled).toBe(true);
    expect((button("Test") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button("Studio (example-studio)"));
    fireEvent.click(button("Next"));
    expect(title()).toBe("Settings: Studio");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 3 }));

    type("Endpoint", "primary");
    fireEvent.click(button("Next"));
    expect(title()).toBe("Credentials: Studio");
    expect(events).toEqual([]);

    type("Public key", "pk");
    type("Private key", "sk");
    fireEvent.click(button("Save"));
    expect(events).toEqual([
      {
        type: "settings.submit",
        integration: "studio",
        adapterId: "example-studio",
        settings: { endpoint: "primary" },
        credentials: { publicKey: "pk", privateKey: "sk" },
      },
    ]);
    expect(input("Private key").value).toBe("");

    view.rerender(<DockConfigure connectors={[STORED, MESSAGING]} onEvent={onEvent} />);
    expect(screen.getAllByText("set")).toHaveLength(2);
    fireEvent.click(button("Next"));
    expect(screen.getByRole("status").textContent).toBe("Connection works");
    fireEvent.click(screen.getAllByRole("button", { name: "Test" })[1]);
    expect(events[1]).toEqual({ type: "settings.test", integration: "studio" });
  });

  it("preselects a single connector, renders the host test panel and disables actions while busy", () => {
    const onEvent = vi.fn();
    render(
      <DockConfigure
        connectors={[MESSAGING]}
        onEvent={onEvent}
        busy
        renderTestPanel={(connector) => <p>panel of {connector.integration}</p>}
      />,
    );

    fireEvent.click(button("Next"));
    fireEvent.click(button("Next"));
    expect((button("Save") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button("Next"));
    expect(screen.getByText("panel of messaging")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Not tested yet");
    expect(onEvent).not.toHaveBeenCalled();
  });
});
