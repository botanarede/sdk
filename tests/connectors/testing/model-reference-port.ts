import { CONNECTOR_CONTRACT_VERSION, defineConnectorManifest } from "../../../src/connectors/index.js";
import type { ModelGatewayPort, ModelRunResult } from "../../../src/connectors/index.js";

/** A synthetic manifest and a correct port over the model fake's default answer shape: one POST, one object. */
export const modelReferenceManifest = defineConnectorManifest({
  adapterId: "reference-model",
  version: "1.0.0",
  contract: CONNECTOR_CONTRACT_VERSION,
  port: "model",
  capabilities: ["model.completions.create"],
  settings: [
    { key: "endpoint", label: "Endpoint", type: "endpoint", required: true },
    { key: "model", label: "Model", type: "select", required: true, options: ["synthetic-model"] },
  ],
  credentials: [{ key: "apiKey", label: "API key", type: "secret", required: false }],
});

function byStatus(status: number): ModelRunResult {
  if (status === 401 || status === 403) return { kind: "invalid_key" };
  if (status === 429) return { kind: "rate_limited" };
  if (status >= 500) return { kind: "unreachable" };
  return { kind: status === 400 || status === 404 || status === 422 ? "rejected" : "provider_error" };
}

export const modelReferencePort: ModelGatewayPort = {
  capabilities: () => ["model.completions.create"],
  async run({ settings, credentials, fetch }, { input }) {
    const answer = await fetch("/run", {
      method: "POST",
      headers: { authorization: `Bearer ${String(credentials["apiKey"])}` },
      body: JSON.stringify({ model: settings["model"], ...input }),
    });
    if (answer.kind === "invalid") return byStatus(answer.status);
    if (answer.kind === "too_large") return { kind: "provider_error" };
    if (answer.kind === "timeout") return { kind: "timeout" };
    if (answer.kind !== "ok") return { kind: "unreachable" };
    if (answer.status !== 200) return byStatus(answer.status);
    const output = (answer.body as { output?: unknown } | null)?.output;
    return typeof output === "object" && output !== null ? { kind: "ok", output } : { kind: "invalid_output" };
  },
};
