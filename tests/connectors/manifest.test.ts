import { describe, expect, it } from "vitest";
import {
  CONNECTOR_CONTRACT_VERSION,
  ConnectorManifestError,
  defineConnectorManifest,
  parseConnectorConfig,
  type ConnectorManifest,
} from "../../src/connectors/index.js";

const manifest = (): ConnectorManifest => ({
  adapterId: "example-adapter",
  version: "1.0.0",
  contract: CONNECTOR_CONTRACT_VERSION,
  port: "studio",
  capabilities: ["studio.sessions.list"],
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
});

describe("defineConnectorManifest", () => {
  it("returns a valid manifest and the contract version is an integer starting at 1", () => {
    expect(CONNECTOR_CONTRACT_VERSION).toBe(1);
    expect(defineConnectorManifest(manifest())).toEqual(manifest());
  });

  it.each([
    ["an uppercase id", { adapterId: "Example" }],
    ["an id that starts with a digit", { adapterId: "1example" }],
    ["a one-character id", { adapterId: "a" }],
    ["an id with a dot", { adapterId: "example.adapter" }],
    ["an id longer than 64", { adapterId: `a${"b".repeat(64)}` }],
    ["a non-integer contract", { contract: 1.5 }],
    ["a zero contract", { contract: 0 }],
    ["an empty version", { version: "" }],
    ["an invalid capability id", { capabilities: ["studio.sessions"] }],
    ["a duplicate capability id", { capabilities: ["studio.sessions.list", "studio.sessions.list"] }],
    ["an extra key", { endpointUrl: "x" }],
  ])("refuses %s", (_name, patch) => {
    expect(() => defineConnectorManifest({ ...manifest(), ...patch } as ConnectorManifest)).toThrow(
      ConnectorManifestError,
    );
  });

  it("refuses an unknown field type, a select without options and options on another type", () => {
    const base = manifest();
    const field = { key: "x", label: "X", required: false };
    for (const bad of [
      { ...field, type: "password" },
      { ...field, type: "select" },
      { ...field, type: "text", options: ["a"] },
      { ...field, type: "select", options: ["a", "a"] },
      { ...field, key: "Bad-Key", type: "text" },
    ]) {
      expect(() => defineConnectorManifest({ ...base, settings: [bad] } as unknown as ConnectorManifest)).toThrow(
        ConnectorManifestError,
      );
    }
  });

  it("refuses a field key used twice across settings and credentials", () => {
    const base = manifest();
    const duplicate = { ...base, credentials: [{ key: "endpoint", label: "E", type: "secret", required: true }] };
    expect(() => defineConnectorManifest(duplicate as ConnectorManifest)).toThrow(/Duplicate field key/);
  });

  it("names a ConnectorManifestError with paths and reasons", () => {
    try {
      defineConnectorManifest({ ...manifest(), adapterId: "Bad Id" });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectorManifestError);
      expect((error as Error).name).toBe("ConnectorManifestError");
      expect((error as ConnectorManifestError).issues[0]?.path).toBe("adapterId");
      expect((error as Error).message).not.toContain("Bad Id");
    }
  });
});

describe("parseConnectorConfig", () => {
  const valid = {
    settings: { endpoint: "primary", region: "a", pageLimit: 25, note: "hello" },
    credentials: { publicKey: "pk-value", privateKey: "sk-value" },
  };

  it("returns the declared settings and credentials", () => {
    expect(parseConnectorConfig(manifest(), valid)).toEqual({ ok: true, ...valid });
  });

  it("accepts a missing optional field and drops undeclared keys", () => {
    const result = parseConnectorConfig(manifest(), {
      settings: { endpoint: "primary", extra: "x" },
      credentials: { publicKey: "p", privateKey: "s", other: "y" },
    });
    expect(result).toEqual({
      ok: true,
      settings: { endpoint: "primary" },
      credentials: { publicKey: "p", privateKey: "s" },
    });
  });

  it("reports a missing required field, per bucket, for absent, null and empty values", () => {
    expect(parseConnectorConfig(manifest(), {})).toEqual({
      ok: false,
      errors: [
        { field: "settings.endpoint", code: "required" },
        { field: "credentials.publicKey", code: "required" },
        { field: "credentials.privateKey", code: "required" },
      ],
    });
    const result = parseConnectorConfig(manifest(), {
      settings: { endpoint: "" },
      credentials: { publicKey: null, privateKey: "s" },
    });
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.errors).toEqual([
      { field: "settings.endpoint", code: "required" },
      { field: "credentials.publicKey", code: "required" },
    ]);
  });

  it("reports a wrong type or value per field", () => {
    const result = parseConnectorConfig(manifest(), {
      settings: { endpoint: "primary", region: "c", pageLimit: "25", note: 5 },
      credentials: { publicKey: 1, privateKey: "s" },
    });
    expect(result.ok ? [] : result.errors).toEqual([
      { field: "settings.region", code: "invalid_value" },
      { field: "settings.pageLimit", code: "invalid_type" },
      { field: "settings.note", code: "invalid_type" },
      { field: "credentials.publicKey", code: "invalid_type" },
    ]);
  });

  it.each(["https://example.test", "a/b", "host:8080", "Primary", " primary", "a b", "api.example.test", "10.0.0.1"])(
    "refuses the endpoint value %j (an id, never a URL)",
    (endpoint) => {
      const result = parseConnectorConfig(manifest(), { ...valid, settings: { endpoint } });
      expect(result.ok ? [] : result.errors).toEqual([{ field: "settings.endpoint", code: "invalid_value" }]);
    },
  );

  it("refuses a non-integer number and a value over the length bound", () => {
    const result = parseConnectorConfig(manifest(), {
      settings: { endpoint: "primary", pageLimit: 1.5, note: "n".repeat(1001) },
      credentials: { publicKey: "p".repeat(4097), privateKey: "s" },
    });
    expect(result.ok ? [] : result.errors).toEqual([
      { field: "settings.pageLimit", code: "invalid_value" },
      { field: "settings.note", code: "invalid_value" },
      { field: "credentials.publicKey", code: "invalid_value" },
    ]);
  });

  it("never echoes a value in an error", () => {
    const secret = "super-secret-value-123";
    const result = parseConnectorConfig(manifest(), {
      settings: { endpoint: secret, region: secret, pageLimit: secret },
      credentials: { publicKey: 42, privateKey: secret.repeat(300) },
    });
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain(secret);
  });

  it("ignores inherited keys and non-object input", () => {
    const inherited = Object.create({ endpoint: "primary" }) as Record<string, unknown>;
    const result = parseConnectorConfig(manifest(), { settings: inherited, credentials: "x" });
    expect(result.ok ? [] : result.errors).toEqual([
      { field: "settings.endpoint", code: "required" },
      { field: "credentials.publicKey", code: "required" },
      { field: "credentials.privateKey", code: "required" },
    ]);
  });

  it("keeps a prototype-named key from reaching the prototype of the result", () => {
    const hand = {
      settings: [{ key: "__proto__", label: "P", type: "text", required: false }],
      credentials: [],
    } as const;
    const input = JSON.parse('{"settings":{"__proto__":"x"}}') as { settings: unknown };
    const result = parseConnectorConfig(hand as unknown as ConnectorManifest, input);
    expect(result.ok && Object.getPrototypeOf(result.settings)).toBeNull();
  });
});
