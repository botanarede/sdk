import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createDockConfigureFlow,
  createDockSettingsForm,
  toDockSettingsSubmit,
  type DockSettingsFormInput,
} from "../../src/dock/index.js";

const INPUT: DockSettingsFormInput = {
  integration: "studio",
  adapterId: "example-studio",
  fields: {
    settings: [
      { key: "endpoint", label: "Endpoint", type: "endpoint", required: true },
      { key: "region", label: "Region", type: "select", required: false, options: ["a", "b"] },
      { key: "pageLimit", label: "Page limit", type: "integer", required: false },
      { key: "note", label: "Note", type: "text", required: false },
    ],
    credentials: [
      { key: "publicKey", label: "Public key", type: "secret", required: true },
      { key: "privateKey", label: "Private key", type: "secret", required: true },
    ],
  },
  endpointOptions: { endpoint: [{ id: "primary", label: "Primary" }] },
};

const STORED: DockSettingsFormInput = {
  ...INPUT,
  values: { endpoint: "primary", region: "b", pageLimit: 25, note: "hello", publicKey: "leaked" },
  secrets: { publicKey: { set: true, updatedAt: "2026-01-02T10:00:00.000Z" }, privateKey: { set: true } },
};

describe("createDockSettingsForm", () => {
  it("builds fields by type and never prefills a secret", () => {
    const model = createDockSettingsForm(STORED);

    expect(model.settings.map((field) => [field.key, field.type, field.secret, field.value])).toEqual([
      ["endpoint", "endpoint", false, "primary"],
      ["region", "select", false, "b"],
      ["pageLimit", "integer", false, "25"],
      ["note", "text", false, "hello"],
    ]);
    expect(model.settings[0].options).toEqual([{ value: "primary", label: "Primary" }]);
    expect(model.credentials.map((field) => field.value)).toEqual(["", ""]);
    expect(model.credentials[0].status).toEqual({ set: true, updatedAt: "2026-01-02T10:00:00.000Z" });
    expect(createDockSettingsForm(INPUT).credentials[0].status).toEqual({ set: false });
    expect(JSON.stringify(model)).not.toContain("leaked");
  });

  it("treats every field of the credentials list as write-only and drops a stored choice that is not offered", () => {
    const model = createDockSettingsForm({
      ...INPUT,
      fields: { settings: INPUT.fields.settings, credentials: [{ ...INPUT.fields.settings[3], key: "account" }] },
      values: { endpoint: "removed", region: "z", account: "stored" },
    });

    expect(model.settings[0].value).toBe("");
    expect(model.settings[1].value).toBe("");
    expect(model.credentials[0]).toMatchObject({ secret: true, value: "" });
  });
});

describe("toDockSettingsSubmit", () => {
  it("carries only the typed secrets and keeps stored settings", () => {
    const result = toDockSettingsSubmit(createDockSettingsForm(STORED), { publicKey: "pk-new", privateKey: "" });

    expect(result).toEqual({
      ok: true,
      event: {
        type: "settings.submit",
        integration: "studio",
        adapterId: "example-studio",
        settings: { endpoint: "primary", region: "b", pageLimit: 25, note: "hello" },
        credentials: { publicKey: "pk-new" },
      },
    });
    expect(result.ok && "privateKey" in result.event.credentials).toBe(false);
  });

  it("requires a secret that is not stored yet", () => {
    const result = toDockSettingsSubmit(createDockSettingsForm(INPUT), { endpoint: "primary", publicKey: "pk" });

    expect(result).toEqual({ ok: false, errors: [{ field: "credentials.privateKey", code: "required" }] });
  });

  it("refuses an endpoint that was not offered and never puts a value in an error", () => {
    const model = createDockSettingsForm(STORED);
    for (const endpoint of ["other", "https://host.invalid"]) {
      const result = toDockSettingsSubmit(model, { endpoint, pageLimit: "1.5" });

      expect(result.ok).toBe(false);
      expect(!result.ok && result.errors.map((error) => error.field).sort()).toEqual([
        "settings.endpoint",
        "settings.pageLimit",
      ]);
      expect(JSON.stringify(result)).not.toContain(endpoint);
    }
  });
});

describe("createDockConfigureFlow", () => {
  it("needs a chosen connector to leave the first step and drops the draft when it changes", () => {
    const flow = createDockConfigureFlow();
    flow.goTo("credentials");
    expect(flow.get().step).toBe("connector");

    flow.select("studio/example-studio");
    flow.goTo("credentials");
    flow.setValue("publicKey", "typed");
    flow.select("messaging/example-messaging");
    expect(flow.get().draft).toEqual({});
  });

  it("drops typed secrets after a submit and moves to the step with an error", () => {
    const flow = createDockConfigureFlow({ selected: "studio/example-studio" });
    const listener = vi.fn();
    flow.subscribe(listener);
    flow.goTo("credentials");
    flow.setValue("endpoint", "other");
    expect(flow.submit(createDockSettingsForm(STORED))).toBeNull();
    expect(flow.get().step).toBe("settings");

    flow.setValue("endpoint", "primary");
    expect(flow.get().errors).toEqual([]);
    flow.setValue("publicKey", "pk-new");
    expect(flow.submit(createDockSettingsForm(STORED))?.credentials).toEqual({ publicKey: "pk-new" });
    expect(flow.get().draft).toEqual({ endpoint: "primary" });
    expect(listener).toHaveBeenCalled();
  });
});

describe("dependent options", () => {
  const dependent = (models: string[]) =>
    createDockSettingsForm({
      ...INPUT,
      fields: {
        settings: [
          INPUT.fields.settings[0],
          { key: "model", label: "Model", type: "select", required: true, options: models },
          INPUT.fields.settings[3],
        ],
        credentials: [{ key: "scope", label: "Scope", type: "select", required: false, options: ["x"] }],
      },
    });

  it("reports one change per new choice, only for option fields that are not write-only", () => {
    const onFieldChange = vi.fn();
    const flow = createDockConfigureFlow({ selected: "studio/example-studio", onFieldChange });
    const model = dependent(["a"]);

    flow.setValue("endpoint", "primary", model.settings[0]);
    flow.setValue("endpoint", "primary", model.settings[0]);
    flow.setValue("note", "text", model.settings[2]);
    flow.setValue("scope", "x", model.credentials[0]);
    expect(onFieldChange.mock.calls).toEqual([["endpoint", "primary"]]);
  });

  it("keeps a value that is still offered and clears one that is not", () => {
    const onFieldChange = vi.fn();
    const flow = createDockConfigureFlow({ selected: "studio/example-studio", onFieldChange });
    flow.setValue("model", "b");
    flow.setValue("note", "text");

    flow.reconcile(dependent(["a", "b"]));
    expect(flow.get().draft).toEqual({ model: "b", note: "text" });
    flow.reconcile(dependent(["c"]));
    expect(flow.get().draft).toEqual({ model: "", note: "text" });
    expect(onFieldChange).not.toHaveBeenCalled();
  });
});

describe("dock sources", () => {
  it("make no network call and use no browser storage", () => {
    for (const directory of ["src/dock", "src/react/dock"]) {
      for (const file of readdirSync(directory)) {
        const source = readFileSync(join(directory, file), "utf8");
        expect(source, file).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage/);
      }
    }
  });
});
