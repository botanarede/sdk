import { CONNECTOR_CONTRACT_VERSION, defineConnectorManifest } from "../../../src/connectors/index.js";
import type { StudioSystemPort, StudioTestReadResult } from "../../../src/connectors/index.js";

/** A synthetic manifest and a correct port over the fake's default answer shape: a login, then a bearer read. */
export const referenceManifest = defineConnectorManifest({
  adapterId: "reference-studio",
  version: "1.0.0",
  contract: CONNECTOR_CONTRACT_VERSION,
  port: "studio",
  capabilities: [],
  settings: [{ key: "endpoint", label: "Endpoint", type: "endpoint", required: true }],
  credentials: [
    { key: "publicKey", label: "Public key", type: "secret", required: true },
    { key: "privateKey", label: "Private key", type: "secret", required: true },
  ],
});

function byTransport(kind: string): StudioTestReadResult {
  return kind === "too_large" ? { kind: "provider_error" } : { kind: "unreachable" };
}

function byStatus(status: number, login: boolean): StudioTestReadResult {
  if (status === 401 || status === 403) return { kind: "invalid_key" };
  if (login && status === 422) return { kind: "invalid_key_format" };
  if (status === 429) return { kind: "rate_limited" };
  return status >= 500 ? { kind: "unreachable" } : { kind: "provider_error" };
}

export const referencePort: StudioSystemPort = {
  capabilities: () => [],
  async testRead({ credentials, fetch }) {
    const login = await fetch("/session", { method: "POST", body: JSON.stringify(credentials) });
    if (login.kind === "invalid") return byStatus(login.status, true);
    if (login.kind !== "ok") return byTransport(login.kind);
    if (login.status !== 200) return byStatus(login.status, true);
    const token = (login.body as { token?: unknown } | null)?.token;
    if (typeof token !== "string") return { kind: "provider_error" };
    const read = await fetch("/items", { headers: { authorization: `Bearer ${token}` } });
    if (read.kind === "invalid") return byStatus(read.status, false);
    if (read.kind !== "ok") return byTransport(read.kind);
    if (read.status !== 200) return byStatus(read.status, false);
    const items = (read.body as { items?: unknown } | null)?.items;
    return Array.isArray(items) ? { kind: "ok", count: items.length } : { kind: "provider_error" };
  },
};
