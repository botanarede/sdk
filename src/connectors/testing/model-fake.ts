import { CONNECTOR_ERROR_CODES } from "../errors.js";
import type { ConnectorContext, ConnectorFetch, ConnectorFetchInit, ConnectorFetchResult } from "../fetch.js";
import type { ConnectorManifest } from "../manifest.js";
import type { ModelRunRequest } from "../model.js";
import { syntheticValue } from "./studio-fake.js";

/**
 * What the fake can be scripted to answer for a run: a valid output, or a provider-answer code a run can return.
 * `invalid_key_format` is left out: a run has no answer that calls a credential malformed.
 */
export const MODEL_FAKE_SCENARIOS = [
  "ok",
  ...CONNECTOR_ERROR_CODES.filter((code) => code !== "invalid_key_format" && code !== "permission_denied"),
] as const;

/** The name of a scenario in `MODEL_FAKE_SCENARIOS`. */
export type ModelFakeScenario = (typeof MODEL_FAKE_SCENARIOS)[number];

/** One request the adapter made through the fake: the path and the init it passed, exactly as given. */
export interface ModelFakeCall {
  readonly path: string;
  readonly init?: ConnectorFetchInit;
}

/** One scripted run: the answers to successive requests. */
export type ModelFakeVariant = readonly ConnectorFetchResult[];

/** What `createModelFake` can change: the scripted answers, the output they stand for and the sensitive values. */
export interface ModelFakeOptions {
  /**
   * Variants per scenario, as in the studio fake: the kit runs every variant and expects the same result from each.
   * The defaults suit the synthetic reference shape (one POST answered with `{ output }`, an object); an adapter
   * whose provider answers differently scripts its own `ok` and `invalid_output` variants and `expectedOutput`.
   */
  readonly answers?: Partial<Record<ModelFakeScenario, readonly ModelFakeVariant[]>>;
  /** The parsed output the scripted `ok` answers stand for. Default `{ answer: "synthetic-answer" }`. */
  readonly expectedOutput?: unknown;
  /** Extra values (for example a token inside a scripted answer) that must never appear in a port result. */
  readonly sensitive?: readonly string[];
}

/** A scripted model provider for one port under test: its `fetch`, the request to run and what was called. */
export interface ModelFake {
  /** The only network access an adapter has under test. It never throws and never touches a real network. */
  readonly fetch: ConnectorFetch;
  /** Every request since the last `script`, in order. */
  readonly calls: readonly ModelFakeCall[];
  /** The synthetic request the kit passes to `run`. Its instructions and text must never appear in a result. */
  readonly request: ModelRunRequest;
  readonly expectedOutput: unknown;
  /** Values that must never appear in a port result: the synthetic credentials and the extra ones. */
  readonly sensitive: readonly string[];
  /** How many variants a scenario has. */
  variants(scenario: ModelFakeScenario): number;
  /** Selects a variant of a scenario (the first by default) and clears the recorded calls. */
  script(scenario: ModelFakeScenario, variant?: number): void;
  /** A context with synthetic settings and credentials for `manifest`, bound to this fake's `fetch`. */
  context(manifest?: Pick<ConnectorManifest, "settings" | "credentials">): ConnectorContext;
}

const DEFAULT_OUTPUT = { answer: "synthetic-answer" };

const REQUEST: ModelRunRequest = {
  task: "synthetic-task",
  schemaId: "synthetic-schema",
  input: {
    instructions: "synthetic-instructions",
    text: "synthetic-input-text",
    outputSchema: {
      type: "object",
      properties: { answer: { type: "string" } },
      required: ["answer"],
      additionalProperties: false,
    },
    maxOutputTokens: 64,
  },
  timeoutMs: 1000,
};

const DEFAULT_ANSWERS: Record<ModelFakeScenario, readonly ModelFakeVariant[]> = {
  ok: [[{ kind: "ok", status: 200, body: { output: DEFAULT_OUTPUT } }]],
  invalid_key: [[{ kind: "invalid", status: 401 }], [{ kind: "ok", status: 401, body: { error: "synthetic" } }]],
  rate_limited: [[{ kind: "invalid", status: 429 }], [{ kind: "ok", status: 429, body: { error: "synthetic" } }]],
  unreachable: [
    [{ kind: "network" }],
    [{ kind: "redirect" }],
    [{ kind: "invalid", status: 500 }],
    [{ kind: "ok", status: 503, body: { error: "synthetic" } }],
  ],
  provider_error: [[{ kind: "too_large" }]],
  rejected: [[{ kind: "invalid", status: 400 }], [{ kind: "ok", status: 400, body: { error: "synthetic" } }]],
  timeout: [[{ kind: "timeout" }]],
  invalid_output: [
    [{ kind: "ok", status: 200, body: {} }],
    [{ kind: "ok", status: 200, body: { output: "synthetic text, not an object" } }],
  ],
};

/** A scripted `ConnectorFetch` for `run`, with recorded calls and synthetic data only. */
export function createModelFake(options: ModelFakeOptions = {}): ModelFake {
  const answers = { ...DEFAULT_ANSWERS, ...options.answers };
  const calls: ModelFakeCall[] = [];
  const sensitive: string[] = [...(options.sensitive ?? [])];
  let steps: ModelFakeVariant = answers.ok[0] ?? [];
  let cursor = 0;

  const fetch: ConnectorFetch = (path, init) => {
    calls.push(init === undefined ? { path } : { path, init });
    const answer = steps[Math.min(cursor, steps.length - 1)] ?? ({ kind: "network" } as const);
    cursor += 1;
    return Promise.resolve(answer);
  };

  return {
    fetch,
    calls,
    request: REQUEST,
    expectedOutput: options.expectedOutput ?? DEFAULT_OUTPUT,
    sensitive,
    variants: (scenario) => answers[scenario].length,
    script(scenario, variant = 0) {
      steps = answers[scenario][variant] ?? [];
      cursor = 0;
      calls.length = 0;
    },
    context(manifest) {
      const settings: Record<string, unknown> = {};
      const credentials: Record<string, unknown> = {};
      for (const field of manifest?.settings ?? []) settings[field.key] = syntheticValue(field);
      for (const field of manifest?.credentials ?? []) {
        const value = syntheticValue(field);
        credentials[field.key] = value;
        if (typeof value === "string" && field.type !== "select" && !sensitive.includes(value)) sensitive.push(value);
      }
      return { settings, credentials, fetch };
    },
  };
}
