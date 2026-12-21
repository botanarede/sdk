import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createDemoDockDataSource,
  DOCK_DEMO_BADGE,
  DOCK_INTENTS,
  DockTraceSchema,
  type DockRunInput,
} from "../../src/dock/index.js";

const SESSION_ID = "123e4567-e89b-42d3-a456-426614174000";

const INTENT_UTTERANCES: Record<(typeof DOCK_INTENTS)[number], string> = {
  schedule: "quero ver os horarios",
  vacancy: "tem vaga?",
  plans: "quais sao os planos",
  contract: "meu contrato",
  balance: "meu saldo",
  due_dates: "data de vencimento",
  book_class: "quero agendar uma aula",
  cancel_class: "quero cancelar uma aula",
  human: "quero falar com um atendente",
  greeting: "ola",
  out_of_scope: "qual a cotacao do dolar",
};

function runInput(text: string, unitId = "demo-agent"): DockRunInput {
  return { unitId, sessionId: SESSION_ID, text };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("createDemoDockDataSource", () => {
  it("lists synthetic units deterministically and exposes the demo badge", async () => {
    const first = createDemoDockDataSource();
    const second = createDemoDockDataSource();
    expect(first.badge).toBe(DOCK_DEMO_BADGE);
    expect(DOCK_DEMO_BADGE).toBe("Demo: no model, channel or backend");

    const firstUnits = await first.listUnits();
    const secondUnits = await second.listUnits();
    expect(firstUnits).toEqual(secondUnits);
    expect(firstUnits.kind).toBe("ok");
    if (firstUnits.kind === "ok") {
      expect(firstUnits.units.length).toBeGreaterThanOrEqual(3);
      expect(firstUnits.units.some((unit) => unit.kind === "agent")).toBe(true);
      expect(firstUnits.units.some((unit) => unit.kind === "chatbot")).toBe(true);
      expect(firstUnits.units.some((unit) => unit.kind === "model")).toBe(true);
      expect(firstUnits.units.every((unit) => /^[a-z0-9-]+$/.test(unit.id))).toBe(true);
    }
  });

  it("returns the same trace for the same input", async () => {
    const source = createDemoDockDataSource();
    const otherSource = createDemoDockDataSource();
    const first = await source.run(runInput("quero ver os horarios"));
    const second = await otherSource.run(runInput("quero ver os horarios"));
    expect(first).toEqual(second);
  });

  it("builds a schema-valid trace for every closed intent", async () => {
    const source = createDemoDockDataSource();
    for (const intent of DOCK_INTENTS) {
      const result = await source.run(runInput(INTENT_UTTERANCES[intent]));
      expect(result.kind, intent).toBe("ok");
      if (result.kind !== "ok") continue;
      expect(() => DockTraceSchema.parse(result.trace)).not.toThrow();
      expect(result.trace.intent?.name).toBe(intent);
      expect(result.trace.steps.length).toBeLessThanOrEqual(32);
      expect(result.trace.latencyMs.total).toBeGreaterThan(0);
    }
  });

  it("marks out-of-scope traces as fallback and the others as direct", async () => {
    const source = createDemoDockDataSource();
    const direct = await source.run(runInput("meu saldo"));
    const fallback = await source.run(runInput("qual a cotacao do dolar"));
    expect(direct.kind === "ok" && direct.trace.fallback).toBe(false);
    expect(fallback.kind === "ok" && fallback.trace.fallback).toBe(true);
  });

  it("maps unit states to typed errors", async () => {
    const source = createDemoDockDataSource();
    expect(await source.run(runInput("ola", "demo-not-configured"))).toEqual({
      kind: "error",
      code: "not_configured",
    });
    expect(await source.run(runInput("ola", "demo-unavailable"))).toEqual({
      kind: "error",
      code: "unavailable",
    });
    expect(await source.run(runInput("ola", "missing-unit"))).toEqual({
      kind: "error",
      code: "invalid_input",
    });
  });

  it("never touches the network or ambient clocks/randomness", async () => {
    const network = vi.fn(() => {
      throw new Error("network access is forbidden in the demo source");
    });
    vi.stubGlobal("fetch", network);
    vi.stubGlobal("XMLHttpRequest", network);
    vi.stubGlobal("WebSocket", network);
    vi.spyOn(Date, "now").mockImplementation(() => {
      throw new Error("clock access is forbidden in the demo source");
    });
    vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("randomness is forbidden in the demo source");
    });

    const source = createDemoDockDataSource();
    const units = await source.listUnits();
    const trace = await source.run(runInput("quero agendar uma aula"));
    expect(units.kind).toBe("ok");
    expect(trace.kind).toBe("ok");
    expect(network).not.toHaveBeenCalled();
  });
});
