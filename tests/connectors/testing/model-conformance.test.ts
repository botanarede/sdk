import { describe, expect, it } from "vitest";
import { CONNECTOR_CONTRACT_VERSION, CONNECTOR_ERROR_CODES } from "../../../src/connectors/index.js";
import type { ConnectorContext, ModelGatewayPort, ModelRunResult } from "../../../src/connectors/index.js";
import { MODEL_FAKE_SCENARIOS, createModelFake, runModelConformance } from "../../../src/connectors/testing/index.js";
import type { ConformanceReport, ModelConformanceOptions } from "../../../src/connectors/testing/index.js";
import { modelReferenceManifest, modelReferencePort } from "./model-reference-port.js";

const failed = (report: ConformanceReport): string[] =>
  report.checks.filter((entry) => !entry.ok).map((entry) => entry.name);

const detail = (report: ConformanceReport, name: string) => report.checks.find((entry) => entry.name === name)?.detail;

const run = (port: ModelGatewayPort, options: ModelConformanceOptions = {}) =>
  runModelConformance(port, { manifest: modelReferenceManifest, ...options });

/** The correct port with one change to what it answers. */
const answering = (
  change: (result: ModelRunResult, context: ConnectorContext) => unknown | Promise<unknown>,
): ModelGatewayPort => ({
  ...modelReferencePort,
  async run(context, request) {
    return (await change(await modelReferencePort.run(context, request), context)) as ModelRunResult;
  },
});

describe("createModelFake", () => {
  it("scripts a valid output and every code a run can answer, and no credential-format code", () => {
    expect([...MODEL_FAKE_SCENARIOS]).toEqual([
      "ok",
      ...CONNECTOR_ERROR_CODES.filter((code) => code !== "invalid_key_format" && code !== "permission_denied"),
    ]);
    const fake = createModelFake();
    expect(MODEL_FAKE_SCENARIOS.map((scenario) => fake.variants(scenario))).toEqual([1, 2, 2, 4, 1, 2, 1, 2]);
  });

  it("answers the scripted variant, repeats the last answer and records each call, then clears them on script", async () => {
    const fake = createModelFake({ answers: { ok: [[{ kind: "network" }, { kind: "timeout" }]] } });
    fake.script("ok");
    expect(await fake.fetch("/a", { method: "POST", body: "{}" })).toEqual({ kind: "network" });
    expect(await fake.fetch("/b")).toEqual({ kind: "timeout" });
    expect(await fake.fetch("/c")).toEqual({ kind: "timeout" });
    expect(fake.calls).toEqual([{ path: "/a", init: { method: "POST", body: "{}" } }, { path: "/b" }, { path: "/c" }]);
    fake.script("timeout", 99);
    expect(fake.calls).toEqual([]);
    expect(await fake.fetch("/d")).toEqual({ kind: "network" });
  });

  it("builds a synthetic context and tracks credential values as sensitive", () => {
    const fake = createModelFake({ sensitive: ["extra"] });
    const context = fake.context(modelReferenceManifest);
    expect(context.settings).toEqual({ endpoint: "synthetic-endpoint", model: "synthetic-model" });
    expect(context.credentials).toEqual({ apiKey: "synthetic-secret-apiKey" });
    expect(fake.sensitive).toEqual(["extra", "synthetic-secret-apiKey"]);
  });
});

describe("runModelConformance with a correct port", () => {
  it("is green against the model fake", async () => {
    const report = await run(modelReferencePort);
    expect(failed(report)).toEqual([]);
    expect(report.passed).toBe(true);
    expect(report.checks.map((entry) => entry.name)).toEqual([
      "manifest is valid",
      "contract version matches",
      "manifest names the model port",
      "capabilities are in the catalogue",
      "port and manifest declare the same capabilities",
      "capabilities have no duplicate id",
      "fake context can be built",
      "run maps ok",
      "run maps invalid_key",
      "run maps rate_limited",
      "run maps unreachable",
      "run maps provider_error",
      "run maps rejected",
      "run maps timeout",
      "run maps invalid_output",
      "run settles within the timeout",
      "run never throws",
      "results carry no credential value or input text",
      "requests name a path only",
      "run makes one request",
    ]);
  });

  it("follows scripted answers for an adapter whose provider answers differently, whatever the key order", async () => {
    const fake = createModelFake({
      answers: { ok: [[{ kind: "ok", status: 200, body: { output: { b: [2], a: 1 } } }]] },
      expectedOutput: { a: 1, b: [2] },
    });
    expect(failed(await run(modelReferencePort, { fake }))).toEqual([]);
  });
});

describe("runModelConformance names the broken behaviour", () => {
  it("reports a missing manifest", async () => {
    expect(failed(await runModelConformance(modelReferencePort))).toEqual([
      "manifest is valid",
      "contract version matches",
      "manifest names the model port",
      "port and manifest declare the same capabilities",
    ]);
  });

  it("reports an invalid manifest", async () => {
    const report = await run(modelReferencePort, { manifest: { ...modelReferenceManifest, adapterId: "Bad Id" } });
    expect(failed(report)).toEqual(["manifest is valid"]);
  });

  it("reports a wrong contract version", async () => {
    const manifest = { ...modelReferenceManifest, contract: CONNECTOR_CONTRACT_VERSION + 1 };
    expect(failed(await run(modelReferencePort, { manifest }))).toEqual(["contract version matches"]);
  });

  it("reports a wrong port", async () => {
    const report = await run(modelReferencePort, { manifest: { ...modelReferenceManifest, port: "studio" } });
    expect(failed(report)).toEqual(["manifest names the model port"]);
    expect(detail(report, "manifest names the model port")).toBe("declared port studio");
  });

  it("reports an unknown capability", async () => {
    const report = await run({ ...modelReferencePort, capabilities: () => ["model.completions.delete"] });
    expect(failed(report)).toEqual([
      "capabilities are in the catalogue",
      "port and manifest declare the same capabilities",
    ]);
  });

  it("reports a port and manifest that declare different capabilities", async () => {
    const report = await run({ ...modelReferencePort, capabilities: () => [] });
    expect(failed(report)).toEqual(["port and manifest declare the same capabilities"]);
  });

  it("reports a duplicate capability id", async () => {
    const report = await run({
      ...modelReferencePort,
      capabilities: () => ["model.completions.create", "model.completions.create"],
    });
    expect(failed(report)).toContain("capabilities have no duplicate id");
  });

  it("reports a fake whose context() fails, not a throw of the port", async () => {
    const fake = {
      ...createModelFake(),
      context: () => {
        throw new Error("synthetic context failure");
      },
    };
    const report = await run(modelReferencePort, { fake });
    expect(failed(report)).toContain("fake context can be built");
    expect(failed(report)).not.toContain("run never throws");
    expect(failed(report)).not.toContain("run makes one request");
    expect(JSON.stringify(report)).not.toContain("synthetic context failure");
  });

  it("reports a wrong mapping by scenario", async () => {
    const report = await run(
      answering((result) => (result.kind === "invalid_output" ? { kind: "provider_error" } : result)),
    );
    expect(failed(report)).toEqual(["run maps invalid_output"]);
  });

  it("reports an ok result that is not the parsed output, and one that carries more", async () => {
    const whole = await run(answering((result) => (result.kind === "ok" ? { kind: "ok", output: {} } : result)));
    expect(failed(whole)).toEqual(["run maps ok"]);
    const extra = await run(answering((result) => ({ ...result, message: "synthetic provider text" })));
    expect(failed(extra)).toEqual(MODEL_FAKE_SCENARIOS.map((scenario) => `run maps ${scenario}`));
  });

  it("reports a thrown error without its message", async () => {
    const report = await run(
      answering((result) => (result.kind === "rejected" ? Promise.reject(new Error("synthetic-input-text")) : result)),
    );
    expect(failed(report)).toEqual(["run maps rejected", "run never throws"]);
    expect(JSON.stringify(report)).not.toContain("synthetic-input-text");
  });

  it("reports a port that never resolves and does not run the other variants", async () => {
    let calls = 0;
    const port: ModelGatewayPort = {
      ...modelReferencePort,
      run: () => {
        calls += 1;
        return new Promise(() => undefined);
      },
    };
    const report = await run(port, { timeoutMs: 20 });
    expect(failed(report)).toContain("run settles within the timeout");
    expect(failed(report)).not.toContain("run makes one request");
    expect(detail(report, "run settles within the timeout")).toBe(
      "no answer after 20 ms for: ok (variant 1); later variants not run",
    );
    expect(calls).toBe(1);
  });

  it("reports a fetch that never resolves", async () => {
    const fake = createModelFake();
    const never = {
      ...fake,
      context: (...args: Parameters<typeof fake.context>) => ({
        ...fake.context(...args),
        fetch: () => new Promise<never>(() => undefined),
      }),
    };
    expect(failed(await run(modelReferencePort, { fake: never, timeoutMs: 20 }))).toContain(
      "run settles within the timeout",
    );
  });

  it.each([
    ["the key", (context: ConnectorContext) => context.credentials["apiKey"]],
    ["the input text", () => createModelFake().request.input.text],
    ["the instructions", () => createModelFake().request.input.instructions],
  ])("reports %s in a result, never by value", async (_name, value) => {
    const report = await run(
      answering((result, context) =>
        result.kind === "ok" ? { kind: "ok", output: { echo: value(context) } } : result,
      ),
    );
    expect(failed(report)).toEqual(["run maps ok", "results carry no credential value or input text"]);
    expect(JSON.stringify(report)).not.toContain("synthetic-");
  });

  it("reports a request that names a host instead of a path", async () => {
    const port: ModelGatewayPort = {
      ...modelReferencePort,
      run: (context, request) =>
        modelReferencePort.run(
          { ...context, fetch: (path, init) => context.fetch(`//other.example${path}`, init) },
          request,
        ),
    };
    expect(failed(await run(port))).toEqual(["requests name a path only"]);
  });

  it("reports a retry inside the adapter", async () => {
    const port: ModelGatewayPort = {
      ...modelReferencePort,
      async run(context, request) {
        const first = await modelReferencePort.run(context, request);
        return first.kind === "timeout" ? modelReferencePort.run(context, request) : first;
      },
    };
    const report = await run(port);
    expect(failed(report)).toEqual(["run makes one request"]);
    expect(detail(report, "run makes one request")).toBe("not exactly one request in: timeout (variant 1): 2");
  });

  it("reports a run that answers without a request", async () => {
    const port: ModelGatewayPort = { ...modelReferencePort, run: async () => ({ kind: "timeout" }) };
    expect(failed(await run(port))).toContain("run makes one request");
  });
});
