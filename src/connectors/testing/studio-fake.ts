import { CONNECTOR_ERROR_CODES } from "../errors.js";
import type { ConnectorContext, ConnectorFetch, ConnectorFetchInit, ConnectorFetchResult } from "../fetch.js";
import { LIST_PAGE_SIZE_DEFAULT, normalizeListInput } from "../list.js";
import type { ListInput, ListPage } from "../list.js";
import type { ConnectorManifest } from "../manifest.js";

/**
 * What the fake can be scripted to answer: a good read, or a provider-answer code a studio read can return.
 * `rejected` is left out: a read has no request a provider can refuse for a reason other than credential or rate.
 * `timeout` and `invalid_output` are left out: they belong to the model port.
 */
export const STUDIO_FAKE_SCENARIOS = [
  "ok",
  ...CONNECTOR_ERROR_CODES.filter(
    (code) => code !== "rejected" && code !== "timeout" && code !== "invalid_output" && code !== "permission_denied",
  ),
] as const;

export type StudioFakeScenario = (typeof STUDIO_FAKE_SCENARIOS)[number];

/**
 * The scenarios of a list read: those of `testRead` plus `permission_denied`, which only a list read can return. A
 * `testRead` never runs this one, so an adapter that predates the code stays conformant.
 */
export const STUDIO_READ_FAKE_SCENARIOS = [...STUDIO_FAKE_SCENARIOS, "permission_denied"] as const;

export type StudioReadFakeScenario = (typeof STUDIO_READ_FAKE_SCENARIOS)[number];

/** One request the adapter made through the fake: the path and the init it passed, exactly as given. */
export interface StudioFakeCall {
  readonly path: string;
  readonly init?: ConnectorFetchInit;
}

/** One scripted run: the answers to successive requests. */
export type StudioFakeVariant = readonly ConnectorFetchResult[];

export interface StudioFakeOptions {
  /**
   * Variants per scenario. A variant is a list of answers given in call order; the last answer repeats when the
   * adapter makes more calls. The conformance kit runs every variant and expects the same result from each, so an
   * error scenario covers an answer with and without a JSON body and every transport failure.
   * The defaults suit the synthetic reference shape (a login answer with a `token`, then a list under `items`);
   * an adapter whose provider answers differently scripts its own `ok` variant and `expectedCount`.
   */
  readonly answers?: Partial<Record<StudioReadFakeScenario, readonly StudioFakeVariant[]>>;
  /** The count the scripted `ok` answers stand for. Default 3. */
  readonly expectedCount?: number;
  /** Extra values (for example a token inside a scripted answer) that must never appear in a port result. */
  readonly sensitive?: readonly string[];
}

export interface StudioFake {
  /** The only network access an adapter has under test. It never throws and never touches a real network. */
  readonly fetch: ConnectorFetch;
  /** Every request since the last `script`, in order. */
  readonly calls: readonly StudioFakeCall[];
  readonly expectedCount: number;
  /** Values that must never appear in a port result: the synthetic credentials and the scripted token. */
  readonly sensitive: readonly string[];
  /** How many variants a scenario has. */
  variants(scenario: StudioReadFakeScenario): number;
  /** Selects a variant of a scenario (the first by default) and clears the recorded calls. */
  script(scenario: StudioReadFakeScenario, variant?: number): void;
  /** A context with synthetic settings and credentials for `manifest`, bound to this fake's `fetch`. */
  context(manifest?: Pick<ConnectorManifest, "settings" | "credentials">): ConnectorContext;
}

const SYNTHETIC_TOKEN = "synthetic-token";

const DEFAULT_ANSWERS: Record<StudioReadFakeScenario, readonly StudioFakeVariant[]> = {
  ok: [
    [
      { kind: "ok", status: 200, body: { token: SYNTHETIC_TOKEN } },
      { kind: "ok", status: 200, body: { items: [{ id: "item-1" }, { id: "item-2" }, { id: "item-3" }] } },
    ],
  ],
  permission_denied: [[{ kind: "invalid", status: 403 }], [{ kind: "ok", status: 403, body: { error: "synthetic" } }]],
  invalid_key: [[{ kind: "invalid", status: 401 }], [{ kind: "ok", status: 401, body: { error: "synthetic" } }]],
  invalid_key_format: [[{ kind: "invalid", status: 422 }], [{ kind: "ok", status: 422, body: { error: "synthetic" } }]],
  rate_limited: [[{ kind: "invalid", status: 429 }], [{ kind: "ok", status: 429, body: { error: "synthetic" } }]],
  unreachable: [
    [{ kind: "network" }],
    [{ kind: "timeout" }],
    [{ kind: "redirect" }],
    [{ kind: "invalid", status: 500 }],
    [{ kind: "ok", status: 503, body: { error: "synthetic" } }],
  ],
  provider_error: [
    [{ kind: "invalid", status: 400 }],
    [{ kind: "ok", status: 400, body: { error: "synthetic" } }],
    [{ kind: "too_large" }],
  ],
};

/** One synthetic value for a manifest field. Shared with the messaging fake; not part of the public entry. */
export function syntheticValue(field: { key: string; type: string; options?: readonly string[] }): string | number {
  switch (field.type) {
    case "integer":
      return 1;
    case "select":
      return field.options?.[0] ?? "";
    case "endpoint":
      return "synthetic-endpoint";
    case "secret":
      return `synthetic-secret-${field.key}`;
    default:
      return `synthetic-${field.key}`;
  }
}

/** A scripted `ConnectorFetch` with recorded calls and synthetic data only. */
export function createStudioFake(options: StudioFakeOptions = {}): StudioFake {
  const answers = { ...DEFAULT_ANSWERS, ...options.answers };
  const calls: StudioFakeCall[] = [];
  const sensitive: string[] = [SYNTHETIC_TOKEN, ...(options.sensitive ?? [])];
  let steps: StudioFakeVariant = answers.ok[0] ?? [];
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
    expectedCount: options.expectedCount ?? 3,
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

/**
 * A correct list function over `total` synthetic items: it applies the page size default, lowers a page size above
 * the maximum and gives the last page no `nextPageToken`. The conformance kit's list checks run against it.
 */
export function createStudioFakeList(
  total: number,
  defaultPageSize: number = LIST_PAGE_SIZE_DEFAULT,
): (input: ListInput) => Promise<ListPage<{ readonly id: string }>> {
  return (input) => {
    const { pageSize, pageToken } = normalizeListInput(input, defaultPageSize);
    const start = pageToken === undefined ? 0 : Number(pageToken);
    const end = Math.min(start + pageSize, total);
    const items = Array.from({ length: Math.max(end - start, 0) }, (_, index) => ({ id: `item-${start + index + 1}` }));
    return Promise.resolve(
      end < total ? { items, nextPageToken: String(end), totalSize: total } : { items, totalSize: total },
    );
  };
}
