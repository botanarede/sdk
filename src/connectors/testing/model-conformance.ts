import type { ConnectorManifest } from "../manifest.js";
import { MODEL_CAPABILITIES } from "../model.js";
import type { ModelGatewayPort } from "../model.js";
import {
  DEFAULT_TIMEOUT_MS,
  PATH_ONLY,
  capabilityChecks,
  carries,
  check,
  contextOf,
  manifestChecks,
  settle,
  textOf,
} from "./conformance.js";
import type { ConformanceCheck, ConformanceReport, Settled } from "./conformance.js";
import { MODEL_FAKE_SCENARIOS, createModelFake } from "./model-fake.js";
import type { ModelFake, ModelFakeScenario } from "./model-fake.js";

/** Options of `runModelConformance`. */
export interface ModelConformanceOptions {
  /** The adapter's manifest. Without it the manifest checks fail, since a port alone does not declare one. */
  readonly manifest?: ConnectorManifest;
  /** The scripted fake. Default `createModelFake()`. */
  readonly fake?: ModelFake;
  /** How long a `run` call may stay unsettled before it fails the `settles within the timeout` check. Default 1000. */
  readonly timeoutMs?: number;
}

const CATALOGUE_IDS: ReadonlySet<string> = new Set(MODEL_CAPABILITIES.map((entry) => entry.id));

interface Scenario extends Settled {
  readonly name: ModelFakeScenario;
  readonly variant: number;
  readonly contextFailed: boolean;
  readonly paths: readonly string[];
}

async function runScenario(
  port: ModelGatewayPort,
  fake: ModelFake,
  name: ModelFakeScenario,
  variant: number,
  timeoutMs: number,
  hung: boolean,
  manifest?: ConnectorManifest,
) {
  fake.script(name, variant);
  const context = contextOf(() => fake.context(manifest));
  // After one call that never settled, the others are not run: a hanging port costs one timeout, not one per variant.
  const settled: Settled =
    context === undefined
      ? { threw: false, timedOut: false, result: undefined }
      : hung
        ? { threw: false, timedOut: true, result: undefined }
        : await settle(() => port.run(context, fake.request), timeoutMs);
  return {
    name,
    variant,
    ...settled,
    contextFailed: context === undefined,
    paths: fake.calls.map((call) => call.path),
  } satisfies Scenario;
}

/** Equality of two parsed JSON values, whatever the key order. */
function sameJson(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
  if (typeof actual !== "object" || typeof expected !== "object" || actual === null || expected === null) return false;
  if (Array.isArray(actual) !== Array.isArray(expected)) return false;
  const keys = Object.keys(expected);
  return (
    Object.keys(actual).length === keys.length &&
    keys.every(
      (key) =>
        Object.hasOwn(actual, key) &&
        sameJson((actual as Record<string, unknown>)[key], (expected as Record<string, unknown>)[key]),
    )
  );
}

/** The result is exactly `{ kind }` or, for a good run, `{ kind: "ok", output }`: nothing else rides along. */
function mapsScenario(scenario: Scenario, fake: ModelFake): boolean {
  if (scenario.contextFailed || scenario.threw || scenario.timedOut) return false;
  if (typeof scenario.result !== "object" || scenario.result === null) return false;
  const result = scenario.result as { kind?: unknown; output?: unknown };
  const keys = Object.keys(scenario.result).sort().join(",");
  if (scenario.name !== "ok") return result.kind === scenario.name && keys === "kind";
  return result.kind === "ok" && keys === "kind,output" && sameJson(result.output, fake.expectedOutput);
}

function why(scenario: Scenario): string {
  if (scenario.contextFailed) return "context failed";
  if (scenario.threw) return "threw";
  return scenario.timedOut ? "timed out" : "unexpected result";
}

/** A call that returned made exactly one request; a call that threw or hung made at most one. */
function retried(scenario: Scenario): boolean {
  if (scenario.paths.length > 1) return true;
  const returned = !scenario.contextFailed && !scenario.threw && !scenario.timedOut;
  return returned && scenario.paths.length !== 1;
}

/**
 * Runs the conformance checks of a model port against a scripted fake and returns a report. Runner-agnostic: it
 * imports no test framework, never throws for a broken adapter and reports each failure as a named check.
 */
export async function runModelConformance(
  port: ModelGatewayPort,
  options: ModelConformanceOptions = {},
): Promise<ConformanceReport> {
  const { manifest, fake = createModelFake(), timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const checks: ConformanceCheck[] = [
    ...manifestChecks(manifest),
    check(
      "manifest names the model port",
      manifest?.port === "model",
      manifest === undefined ? "no manifest supplied" : `declared port ${manifest.port}`,
    ),
    ...capabilityChecks(port, manifest, CATALOGUE_IDS),
  ];

  const scenarios: Scenario[] = [];
  for (const name of MODEL_FAKE_SCENARIOS) {
    for (let variant = 0; variant < fake.variants(name); variant += 1) {
      scenarios.push(
        await runScenario(
          port,
          fake,
          name,
          variant,
          timeoutMs,
          scenarios.some((scenario) => scenario.timedOut),
          manifest,
        ),
      );
    }
  }
  const label = (scenario: Scenario) => `${scenario.name} (variant ${scenario.variant + 1})`;

  const noContext = scenarios.filter((scenario) => scenario.contextFailed).map(label);
  checks.push(
    check("fake context can be built", noContext.length === 0, `context() failed for: ${noContext.join(", ")}`),
  );

  for (const name of MODEL_FAKE_SCENARIOS) {
    const wrong = scenarios.filter((scenario) => scenario.name === name && !mapsScenario(scenario, fake));
    checks.push(
      check(
        `run maps ${name}`,
        wrong.length === 0,
        wrong.map((scenario) => `${why(scenario)} for variant ${scenario.variant + 1}`).join("; "),
      ),
    );
  }
  const stuck = scenarios.filter((scenario) => scenario.timedOut).map(label);
  checks.push(
    check(
      "run settles within the timeout",
      stuck.length === 0,
      `no answer after ${timeoutMs} ms for: ${stuck[0]}; later variants not run`,
    ),
  );
  const thrown = scenarios.filter((scenario) => scenario.threw).map(label);
  checks.push(check("run never throws", thrown.length === 0, `threw for: ${thrown.join(", ")}`));

  const secrets = [fake.request.input.instructions, fake.request.input.text, ...fake.sensitive];
  const leaking = scenarios.filter((scenario) => {
    const text = textOf(scenario.result);
    return text === undefined || carries(text, secrets);
  });
  checks.push(
    check(
      "results carry no credential value or input text",
      leaking.length === 0,
      `credential value, input text or unserialisable result in: ${leaking.map(label).join(", ")}`,
    ),
  );

  const badPaths = scenarios.filter((scenario) => scenario.paths.some((path) => !PATH_ONLY.test(path)));
  checks.push(
    check(
      "requests name a path only",
      badPaths.length === 0,
      `not a single-slash path in: ${badPaths.map(label).join(", ")}`,
    ),
  );

  const retrying = scenarios.filter(retried);
  checks.push(
    check(
      "run makes one request",
      retrying.length === 0,
      `not exactly one request in: ${retrying.map((scenario) => `${label(scenario)}: ${scenario.paths.length}`).join(", ")}`,
    ),
  );

  return { passed: checks.every((entry) => entry.ok), checks };
}
