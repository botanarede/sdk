import type { ConnectorManifest } from "../manifest.js";
import { MESSAGING_CAPABILITIES } from "../messaging.js";
import type { MessagingChannelPort } from "../messaging.js";
import {
  DEFAULT_TIMEOUT_MS,
  PATH_ONLY,
  capabilityChecks,
  check,
  contextOf,
  manifestChecks,
  settle,
  textOf,
} from "./conformance.js";
import type { ConformanceCheck, ConformanceReport, Settled } from "./conformance.js";
import { MESSAGING_FAKE_SCENARIOS, createMessagingFake } from "./messaging-fake.js";
import type { MessagingFake, MessagingFakeInbound, MessagingFakeScenario } from "./messaging-fake.js";

export interface MessagingConformanceOptions {
  /** The adapter's manifest. Without it the manifest checks fail, since a port alone does not declare one. */
  readonly manifest?: ConnectorManifest;
  /** The scripted fake. Default `createMessagingFake()`. */
  readonly fake?: MessagingFake;
  /** How long a `testSend` call may stay unsettled before it fails the `settles within the timeout` check. Default 1000. */
  readonly timeoutMs?: number;
}

const CATALOGUE_IDS: ReadonlySet<string> = new Set(MESSAGING_CAPABILITIES.map((entry) => entry.id));

interface Scenario extends Settled {
  readonly name: MessagingFakeScenario;
  readonly variant: number;
  readonly contextFailed: boolean;
  readonly paths: readonly string[];
}

async function runScenario(
  port: MessagingChannelPort,
  fake: MessagingFake,
  name: MessagingFakeScenario,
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
        : await settle(() => port.testSend(context, { to: fake.recipient }), timeoutMs);
  return {
    name,
    variant,
    ...settled,
    contextFailed: context === undefined,
    paths: fake.calls.map((call) => call.path),
  } satisfies Scenario;
}

/** The result is exactly `{ kind }` with the scripted scenario's kind: nothing else rides along. */
function mapsScenario(scenario: Scenario): boolean {
  if (scenario.contextFailed || scenario.threw || scenario.timedOut) return false;
  if (typeof scenario.result !== "object" || scenario.result === null) return false;
  const result = scenario.result as { kind?: unknown };
  return result.kind === scenario.name && Object.keys(scenario.result).join(",") === "kind";
}

function why(scenario: Scenario): string {
  if (scenario.contextFailed) return "context failed";
  if (scenario.threw) return "threw";
  return scenario.timedOut ? "timed out" : "unexpected result";
}

interface Inbound extends MessagingFakeInbound {
  readonly threw: boolean;
  readonly result: unknown;
}

/** Exactly `{ messageIds, statusUpdates, ignored }`: an array of strings and two non-negative integers. */
function isSummary(value: unknown): value is { messageIds: string[]; statusUpdates: number; ignored: number } {
  if (typeof value !== "object" || value === null) return false;
  const summary = value as Record<string, unknown>;
  const count = (entry: unknown) => typeof entry === "number" && Number.isInteger(entry) && entry >= 0;
  return (
    Object.keys(summary).sort().join(",") === "ignored,messageIds,statusUpdates" &&
    Array.isArray(summary["messageIds"]) &&
    summary["messageIds"].every((id) => typeof id === "string") &&
    count(summary["statusUpdates"]) &&
    count(summary["ignored"])
  );
}

/** The count of the account's events matches what the fake's case says a correct adapter reports. */
function countsMatch(entry: Inbound): boolean {
  if (!isSummary(entry.result)) return false;
  const { messageIds, statusUpdates, ignored } = entry.result;
  const sorted = (ids: readonly string[]) => [...ids].sort().join("\n");
  return (
    sorted(messageIds) === sorted(entry.expected.messageIds) &&
    statusUpdates === entry.expected.statusUpdates &&
    (entry.expected.ignored === undefined || ignored === entry.expected.ignored)
  );
}

/**
 * Runs the conformance checks of a messaging port against a scripted fake and returns a report. Runner-agnostic: it
 * imports no test framework, never throws for a broken adapter and reports each failure as a named check. A
 * separate function from `runConformance`: the two ports have different methods.
 */
export async function runMessagingConformance(
  port: MessagingChannelPort,
  options: MessagingConformanceOptions = {},
): Promise<ConformanceReport> {
  const { manifest, fake = createMessagingFake(), timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const checks: ConformanceCheck[] = [
    ...manifestChecks(manifest),
    check(
      "manifest names the messaging port",
      manifest?.port === "messaging",
      manifest === undefined ? "no manifest supplied" : `declared port ${manifest.port}`,
    ),
    ...capabilityChecks(port, manifest, CATALOGUE_IDS),
  ];

  const scenarios: Scenario[] = [];
  for (const name of MESSAGING_FAKE_SCENARIOS) {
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

  for (const name of MESSAGING_FAKE_SCENARIOS) {
    const wrong = scenarios.filter((scenario) => scenario.name === name && !mapsScenario(scenario));
    checks.push(
      check(
        `testSend maps ${name}`,
        wrong.length === 0,
        wrong.map((scenario) => `${why(scenario)} for variant ${scenario.variant + 1}`).join("; "),
      ),
    );
  }
  const stuck = scenarios.filter((scenario) => scenario.timedOut).map(label);
  checks.push(
    check(
      "testSend settles within the timeout",
      stuck.length === 0,
      `no answer after ${timeoutMs} ms for: ${stuck[0]}; later variants not run`,
    ),
  );
  const thrown = scenarios.filter((scenario) => scenario.threw).map(label);
  checks.push(check("testSend never throws", thrown.length === 0, `threw for: ${thrown.join(", ")}`));

  const context = contextOf(() => fake.context(manifest));
  const inbound: Inbound[] = [];
  for (const entry of fake.inbound) {
    let threw = context === undefined;
    let result: unknown;
    if (context !== undefined) {
      try {
        result = port.parse(context.settings, entry.body);
        // An untyped adapter may return a promise; its rejection must not escape the kit as an unhandled one.
        if (result instanceof Promise) result.catch(() => undefined);
      } catch {
        threw = true;
      }
    }
    inbound.push({ ...entry, threw, result });
  }
  const leaking = [
    ...scenarios.map((scenario) => ({ name: label(scenario), result: scenario.result })),
    ...inbound.map((entry) => ({ name: `parse ${entry.name}`, result: entry.result })),
  ].filter(({ result }) => {
    const text = textOf(result);
    return text === undefined || [fake.recipient, ...fake.sensitive].some((value) => text.includes(value));
  });
  checks.push(
    check(
      "results carry no credential value or recipient",
      leaking.length === 0,
      `credential value, recipient or unserialisable result in: ${leaking.map((entry) => entry.name).join(", ")}`,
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

  const parseThrew = inbound.filter((entry) => entry.threw).map((entry) => entry.name);
  checks.push(
    check(
      "parse never throws",
      parseThrew.length === 0,
      context === undefined ? "context() failed" : `threw for: ${parseThrew.join(", ")}`,
    ),
  );
  const badShape = inbound.filter((entry) => !entry.threw && !isSummary(entry.result)).map((entry) => entry.name);
  checks.push(check("parse returns a summary", badShape.length === 0, `not a summary for: ${badShape.join(", ")}`));
  const miscounted = inbound
    .filter((entry) => !entry.threw && isSummary(entry.result) && !countsMatch(entry))
    .map((entry) => entry.name);
  checks.push(
    check(
      "parse counts only the own account",
      miscounted.length === 0,
      `unexpected counts for: ${miscounted.join(", ")}`,
    ),
  );

  return { passed: checks.every((entry) => entry.ok), checks };
}
