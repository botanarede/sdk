import { CONNECTOR_ERROR_CODES } from "../errors.js";
import type { ConnectorContext, ConnectorFetch, ConnectorFetchInit, ConnectorFetchResult } from "../fetch.js";
import type { ConnectorManifest } from "../manifest.js";
import { syntheticValue } from "./studio-fake.js";

/**
 * What the fake can be scripted to answer for a test send: a good send, or a provider-answer code a send can
 * return. `invalid_key_format` is left out: a send has no answer that calls a credential malformed.
 * `timeout` and `invalid_output` are left out: they belong to the model port.
 */
export const MESSAGING_FAKE_SCENARIOS = [
  "sent",
  ...CONNECTOR_ERROR_CODES.filter(
    (code) =>
      code !== "invalid_key_format" && code !== "timeout" && code !== "invalid_output" && code !== "permission_denied",
  ),
] as const;

export type MessagingFakeScenario = (typeof MESSAGING_FAKE_SCENARIOS)[number];

/** One request the adapter made through the fake: the path and the init it passed, exactly as given. */
export interface MessagingFakeCall {
  readonly path: string;
  readonly init?: ConnectorFetchInit;
}

/** One scripted run: the answers to successive requests. */
export type MessagingFakeVariant = readonly ConnectorFetchResult[];

/** One synthetic inbound body for `parse`, with the counts a correct adapter reports for it. */
export interface MessagingFakeInbound {
  readonly name: string;
  readonly body: unknown;
  readonly expected: {
    readonly messageIds: readonly string[];
    readonly statusUpdates: number;
    /** Left out when the adapter may count a malformed event as ignored or not at all. */
    readonly ignored?: number;
  };
}

export interface MessagingFakeOptions {
  /**
   * Variants per scenario, as in the studio fake: the kit runs every variant and expects the same result from each.
   * The defaults suit the synthetic reference shape (one POST answered with `{ id }`); an adapter whose provider
   * answers differently scripts its own.
   */
  readonly answers?: Partial<Record<MessagingFakeScenario, readonly MessagingFakeVariant[]>>;
  /** The setting that holds the adapter's own account id. The fake fills it with `account`. Default `accountId`. */
  readonly accountSetting?: string;
  /** The synthetic own account id. Default `synthetic-account`. */
  readonly account?: string;
  /**
   * Inbound bodies for `parse` with their expected counts. The defaults suit the synthetic reference shape
   * `{ account, messages: [{ id }], statuses: [{ id }] }`; an adapter whose provider sends another shape supplies
   * its own: the account's events, another account's events and malformed bodies.
   */
  readonly inbound?: readonly MessagingFakeInbound[];
  /** Extra values (for example a token inside a scripted answer) that must never appear in a port result. */
  readonly sensitive?: readonly string[];
  /**
   * Setting values that replace the synthetic ones `context()` builds, by field key, for an adapter that needs a
   * particular format. Change the own account with `account`, not here: the inbound cases follow `account` only.
   */
  readonly settings?: Readonly<Record<string, unknown>>;
  /**
   * Credential values that replace the synthetic ones, by field key. A string value of a field that is not a
   * `select` must never appear in a port result, like a synthetic one.
   */
  readonly credentials?: Readonly<Record<string, unknown>>;
}

export interface MessagingFake {
  /** The only network access an adapter has under test. It never throws and never touches a real network. */
  readonly fetch: ConnectorFetch;
  /** Every request since the last `script`, in order. */
  readonly calls: readonly MessagingFakeCall[];
  /** The synthetic recipient the kit passes to `testSend`. It must never appear in a port result. */
  readonly recipient: string;
  readonly account: string;
  /** Values that must never appear in a port result: the synthetic credentials and the extra ones. */
  readonly sensitive: readonly string[];
  readonly inbound: readonly MessagingFakeInbound[];
  /** How many variants a scenario has. */
  variants(scenario: MessagingFakeScenario): number;
  /** Selects a variant of a scenario (the first by default) and clears the recorded calls. */
  script(scenario: MessagingFakeScenario, variant?: number): void;
  /** A context with synthetic settings and credentials for `manifest`, bound to this fake's `fetch`. */
  context(manifest?: Pick<ConnectorManifest, "settings" | "credentials">): ConnectorContext;
}

const DEFAULT_ACCOUNT = "synthetic-account";
const OTHER_ACCOUNT = "synthetic-other-account";
const RECIPIENT = "synthetic-recipient";

const DEFAULT_ANSWERS: Record<MessagingFakeScenario, readonly MessagingFakeVariant[]> = {
  sent: [[{ kind: "ok", status: 200, body: { id: "synthetic-message-id" } }]],
  invalid_key: [[{ kind: "invalid", status: 401 }], [{ kind: "ok", status: 401, body: { error: "synthetic" } }]],
  rate_limited: [[{ kind: "invalid", status: 429 }], [{ kind: "ok", status: 429, body: { error: "synthetic" } }]],
  unreachable: [
    [{ kind: "network" }],
    [{ kind: "timeout" }],
    [{ kind: "redirect" }],
    [{ kind: "invalid", status: 500 }],
    [{ kind: "ok", status: 503, body: { error: "synthetic" } }],
  ],
  provider_error: [[{ kind: "too_large" }]],
  rejected: [[{ kind: "invalid", status: 400 }], [{ kind: "ok", status: 400, body: { error: "synthetic" } }]],
};

function inboundBody(account: string, messages: number, statuses: number): unknown {
  return {
    account,
    messages: Array.from({ length: messages }, (_, index) => ({ id: `synthetic-message-${index + 1}` })),
    statuses: Array.from({ length: statuses }, (_, index) => ({ id: `synthetic-status-${index + 1}` })),
  };
}

function defaultInbound(account: string): readonly MessagingFakeInbound[] {
  const none = { messageIds: [], statusUpdates: 0 };
  return [
    {
      name: "own account",
      body: inboundBody(account, 2, 1),
      expected: { messageIds: ["synthetic-message-1", "synthetic-message-2"], statusUpdates: 1, ignored: 0 },
    },
    { name: "other account", body: inboundBody(OTHER_ACCOUNT, 2, 1), expected: { ...none, ignored: 3 } },
    { name: "malformed null", body: null, expected: none },
    { name: "malformed text", body: "synthetic", expected: none },
    { name: "malformed empty object", body: {}, expected: none },
    { name: "malformed field types", body: { account, messages: "synthetic", statuses: 7 }, expected: none },
  ];
}

/** A scripted `ConnectorFetch` for `testSend` and synthetic inbound bodies for `parse`, with synthetic data only. */
export function createMessagingFake(options: MessagingFakeOptions = {}): MessagingFake {
  const answers = { ...DEFAULT_ANSWERS, ...options.answers };
  const account = options.account ?? DEFAULT_ACCOUNT;
  const accountSetting = options.accountSetting ?? "accountId";
  const calls: MessagingFakeCall[] = [];
  const sensitive: string[] = [...(options.sensitive ?? [])];
  let steps: MessagingFakeVariant = answers.sent[0] ?? [];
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
    recipient: RECIPIENT,
    account,
    sensitive,
    inbound: options.inbound ?? defaultInbound(account),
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
      settings[accountSetting] = account;
      Object.assign(settings, options.settings);
      for (const field of manifest?.credentials ?? []) credentials[field.key] = syntheticValue(field);
      Object.assign(credentials, options.credentials);
      const selects = new Set(
        manifest?.credentials.filter((field) => field.type === "select").map((field) => field.key),
      );
      for (const [key, value] of Object.entries(credentials)) {
        if (typeof value !== "string" || value === "" || selects.has(key)) continue;
        if (!sensitive.includes(value)) sensitive.push(value);
      }
      return { settings, credentials, fetch };
    },
  };
}
