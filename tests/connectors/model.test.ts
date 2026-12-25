import { describe, expect, it } from "vitest";
import {
  CAPABILITY_ID_PATTERN,
  CapabilityCatalogueSchema,
  CONNECTOR_CONTRACT_VERSION,
  CONNECTOR_ERROR_CODES,
  MESSAGING_CAPABILITIES,
  MODEL_CAPABILITIES,
  STUDIO_CAPABILITIES,
  defineConnectorManifest,
} from "../../src/connectors/index.js";
import type {
  CapabilityId,
  ConnectorContext,
  ModelCapabilityId,
  ModelGatewayPort,
  ModelRunRequest,
  ModelRunResult,
} from "../../src/connectors/index.js";

describe("model capability catalogue", () => {
  it("is a valid catalogue: unique ids that match the naming pattern, each with an effect", () => {
    expect(CapabilityCatalogueSchema.safeParse(MODEL_CAPABILITIES).success).toBe(true);
    for (const entry of MODEL_CAPABILITIES) expect(entry.id).toMatch(CAPABILITY_ID_PATTERN);
  });

  it("lists exactly one read id", () => {
    expect(MODEL_CAPABILITIES.map((entry) => [entry.id, entry.effect])).toEqual([["model.completions.create", "read"]]);
  });

  it("has no id for the task and stays in its own domain", () => {
    const others = new Set<string>([...STUDIO_CAPABILITIES, ...MESSAGING_CAPABILITIES].map((entry) => entry.id));
    for (const entry of MODEL_CAPABILITIES) {
      expect(others.has(entry.id)).toBe(false);
      expect(entry.id.startsWith("model.")).toBe(true);
      expect(entry.id).not.toMatch(/extract|draft|task/i);
    }
  });

  it("refuses a duplicate id", () => {
    expect(CapabilityCatalogueSchema.safeParse([...MODEL_CAPABILITIES, MODEL_CAPABILITIES[0]]).success).toBe(false);
  });
});

describe("model gateway port types", () => {
  const manifest = defineConnectorManifest({
    adapterId: "reference-model",
    version: "1.0.0",
    contract: CONNECTOR_CONTRACT_VERSION,
    port: "model",
    capabilities: MODEL_CAPABILITIES.map((entry) => entry.id),
    settings: [{ key: "endpoint", label: "Endpoint", type: "endpoint", required: true }],
    credentials: [{ key: "token", label: "Token", type: "secret", required: false }],
  });

  const port: ModelGatewayPort = {
    capabilities: (): readonly CapabilityId[] => MODEL_CAPABILITIES.map((entry) => entry.id),
    async run(context: ConnectorContext, request: ModelRunRequest): Promise<ModelRunResult> {
      const answer = await context.fetch("/run", { method: "POST", body: JSON.stringify({ n: request.timeoutMs }) });
      if (answer.kind === "timeout") return { kind: "timeout" };
      return answer.kind === "ok" ? { kind: "ok", output: answer.body } : { kind: "invalid_output" };
    },
  };

  const request: ModelRunRequest = {
    task: "synthetic-task",
    schemaId: "synthetic-schema",
    input: { instructions: "synthetic", text: "synthetic", outputSchema: { type: "object" }, maxOutputTokens: 16 },
    timeoutMs: 1000,
  };

  it("lets a port implement run and a manifest declare the catalogue id", async () => {
    expect(manifest.port).toBe("model");
    expect(port.capabilities()).toEqual(manifest.capabilities);
    const context = (kind: "ok" | "timeout"): ConnectorContext => ({
      settings: {},
      credentials: {},
      fetch: async () => (kind === "ok" ? { kind, status: 200, body: { a: 1 } } : { kind }),
    });
    expect(await port.run(context("ok"), request)).toEqual({ kind: "ok", output: { a: 1 } });
    expect(await port.run(context("timeout"), request)).toEqual({ kind: "timeout" });
  });

  it("types the result as ok with an output or a closed error code, and the id as the catalogue id", () => {
    const ok: ModelRunResult = { kind: "ok", output: { a: 1 } };
    const invalid: ModelRunResult = { kind: "invalid_output" };
    const id: ModelCapabilityId = "model.completions.create";
    // @ts-expect-error a result kind outside `ok` and the error codes is refused
    const unknownKind: ModelRunResult = { kind: "queued" };
    // @ts-expect-error an id outside the catalogue is refused
    const unknownId: ModelCapabilityId = "model.completions.delete";
    // @ts-expect-error an error result carries no output
    const errorWithOutput: ModelRunResult = { kind: "timeout", output: {} };
    expect([ok, invalid, id, CONNECTOR_ERROR_CODES.length, unknownKind, unknownId, errorWithOutput]).toBeDefined();
  });
});
