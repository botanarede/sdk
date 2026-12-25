import { z } from "zod";
import { CONNECTOR_CONTRACT_VERSION, ConnectorManifestSchema } from "../manifest.js";
import type { ConnectorManifest } from "../manifest.js";
import { LIST_PAGE_SIZE_MAX, listOutputSchema } from "../list.js";
import type { ListInput, ListPage } from "../list.js";
import { STUDIO_CAPABILITIES } from "../studio.js";
import type { StudioSystemPort } from "../studio.js";
import { STUDIO_FAKE_SCENARIOS, createStudioFake } from "./studio-fake.js";
import type { StudioFake, StudioFakeScenario } from "./studio-fake.js";

export interface ConformanceCheck {
  readonly name: string;
  readonly ok: boolean;
  /** Names what failed (a scenario, a capability id, a path). Never a value read from the adapter or the fake. */
  readonly detail?: string;
}

export interface ConformanceReport {
  readonly passed: boolean;
  readonly checks: readonly ConformanceCheck[];
}

/** A list capability under test. Give it more than 100 items so the page-size check can observe the lowering. */
export interface ConformanceListSubject {
  readonly name: string;
  readonly list: (input: ListInput) => Promise<ListPage<unknown>>;
}

export interface ConformanceOptions {
  /** The adapter's manifest. Without it the manifest checks fail, since a port alone does not declare one. */
  readonly manifest?: ConnectorManifest;
  readonly lists?: readonly ConformanceListSubject[];
  /**
   * How long a port call or a list call may stay unsettled before it fails the `settles within the timeout` check.
   * Default 1000.
   */
  readonly timeoutMs?: number;
}

/** A host never follows more than this many pages in a check; a list that does not end by then is broken. */
const MAX_PAGES = 1000;

/** The fake answers at once, so a port call that is still pending after this long never settles. */
export const DEFAULT_TIMEOUT_MS = 1000;

// A single leading slash, then no whitespace, fragment or backslash (URL parsing reads a backslash as a slash).
export const PATH_ONLY = /^\/(?![/\\])[^\s#\\]*$/;

const CATALOGUE_IDS: ReadonlySet<string> = new Set(STUDIO_CAPABILITIES.map((entry) => entry.id));

export const check = (name: string, ok: boolean, detail?: string): ConformanceCheck =>
  detail === undefined || ok ? { name, ok } : { name, ok, detail };

export function duplicates(ids: readonly string[]): string[] {
  return ids.filter((id, index) => ids.indexOf(id) !== index);
}

/** The outcome of one port call: it threw, it did not settle within the timeout, or it returned `result`. */
export interface Settled {
  readonly threw: boolean;
  readonly timedOut: boolean;
  readonly result: unknown;
}

/** Runs one port call and never rejects or hangs: a throw (also a synchronous one) and a timeout are outcomes. */
export async function settle(call: () => Promise<unknown>, timeoutMs: number): Promise<Settled> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Settled>((resolve) => {
    timer = setTimeout(() => resolve({ threw: false, timedOut: true, result: undefined }), timeoutMs);
  });
  const outcome = Promise.resolve()
    .then(call)
    .then(
      (result): Settled => ({ threw: false, timedOut: false, result }),
      (): Settled => ({ threw: true, timedOut: false, result: undefined }),
    );
  try {
    return await Promise.race([outcome, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** The fake's context for `manifest`, or `undefined` when building it fails (its own named check, never `threw`). */
export function contextOf<C>(build: () => C): C | undefined {
  try {
    return build();
  } catch {
    return undefined;
  }
}

/** The JSON text of a result, or `undefined` when it cannot be serialised. */
export function textOf(value: unknown): string | undefined {
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return undefined;
  }
}

/** Whether serialised `text` holds any of `values`, as given or JSON-escaped (a value with quotes or line breaks). */
export function carries(text: string, values: readonly string[]): boolean {
  return values.some((value) => text.includes(value) || text.includes(JSON.stringify(value).slice(1, -1)));
}

/** `manifest is valid` and `contract version matches`: the two checks every port runner starts with. */
export function manifestChecks(manifest: ConnectorManifest | undefined): ConformanceCheck[] {
  const parsed = manifest === undefined ? undefined : ConnectorManifestSchema.safeParse(manifest);
  return [
    check(
      "manifest is valid",
      parsed?.success === true,
      parsed === undefined
        ? "no manifest supplied"
        : parsed.success
          ? undefined
          : parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("; "),
    ),
    check(
      "contract version matches",
      manifest?.contract === CONNECTOR_CONTRACT_VERSION,
      manifest === undefined
        ? "no manifest supplied"
        : `declared ${manifest.contract}, expected ${CONNECTOR_CONTRACT_VERSION}`,
    ),
  ];
}

/** The three capability checks of a port against its catalogue and its manifest. */
export function capabilityChecks(
  port: { capabilities(): readonly string[] },
  manifest: ConnectorManifest | undefined,
  catalogue: ReadonlySet<string>,
): ConformanceCheck[] {
  let declared: string[] = [];
  let listed = true;
  try {
    declared = [...port.capabilities()];
  } catch {
    listed = false;
  }
  const unknown = [...new Set([...declared, ...(manifest?.capabilities ?? [])])].filter((id) => !catalogue.has(id));
  const manifestIds = manifest?.capabilities ?? [];
  const sameIds = declared.length === manifestIds.length && declared.every((id) => manifestIds.includes(id));
  const repeated = duplicates(declared);
  return [
    check(
      "capabilities are in the catalogue",
      listed && unknown.length === 0,
      listed ? `not in the catalogue: ${unknown.join(", ")}` : "capabilities() threw",
    ),
    check(
      "port and manifest declare the same capabilities",
      manifest !== undefined && sameIds,
      manifest === undefined ? "no manifest supplied" : "capabilities() differs from the manifest",
    ),
    check("capabilities have no duplicate id", repeated.length === 0, `duplicate: ${repeated.join(", ")}`),
  ];
}

interface Scenario extends Settled {
  readonly name: StudioFakeScenario;
  readonly variant: number;
  readonly contextFailed: boolean;
  readonly paths: readonly string[];
}

async function runScenario(
  port: StudioSystemPort,
  fake: StudioFake,
  name: StudioFakeScenario,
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
        : await settle(() => port.testRead(context), timeoutMs);
  return {
    name,
    variant,
    ...settled,
    contextFailed: context === undefined,
    paths: fake.calls.map((call) => call.path),
  } satisfies Scenario;
}

/** Names what went wrong with a scenario, without a value. */
function why(scenario: Scenario): string {
  if (scenario.contextFailed) return "context failed";
  if (scenario.threw) return "threw";
  return scenario.timedOut ? "timed out" : "unexpected result";
}

/** The result is exactly `{ kind }` or, for a good read, `{ kind: "ok", count }`: nothing else rides along. */
function mapsScenario(scenario: Scenario, fake: StudioFake): boolean {
  if (
    scenario.contextFailed ||
    scenario.threw ||
    scenario.timedOut ||
    typeof scenario.result !== "object" ||
    scenario.result === null
  )
    return false;
  const result = scenario.result as { kind?: unknown; count?: unknown };
  const keys = Object.keys(scenario.result).sort().join(",");
  if (scenario.name !== "ok") return result.kind === scenario.name && keys === "kind";
  return result.kind === "ok" && result.count === fake.expectedCount && keys === "count,kind";
}

const anyPage = listOutputSchema(z.unknown());

async function listChecks(
  subject: ConformanceListSubject,
  timeoutMs: number,
): Promise<{ readonly checks: ConformanceCheck[]; readonly hung: boolean }> {
  const lowered = `list ${subject.name} lowers a page size above ${LIST_PAGE_SIZE_MAX}`;
  const ends = `list ${subject.name} gives the last page no nextPageToken`;
  const checks: ConformanceCheck[] = [];
  let hung = false;
  // Like `testRead`, a list that hangs costs one timeout: later calls to it are not made.
  const list = async (input: ListInput): Promise<unknown> => {
    const outcome = hung ? undefined : await settle(() => subject.list(input), timeoutMs);
    hung = outcome === undefined || outcome.timedOut;
    if (outcome === undefined || outcome.timedOut || outcome.threw) throw new Error("list did not return");
    return outcome.result;
  };
  const failure = () => (hung ? `no answer after ${timeoutMs} ms` : "list threw");
  try {
    const page = anyPage.safeParse(await list({ pageSize: LIST_PAGE_SIZE_MAX * 10 }));
    if (!page.success) checks.push(check(lowered, false, "output does not follow the list shape"));
    else if (page.data.items.length > LIST_PAGE_SIZE_MAX)
      checks.push(check(lowered, false, `${page.data.items.length} items returned`));
    else {
      // A list of 100 items or fewer cannot show the lowering, but it can show that the page size is applied at all.
      const one = anyPage.safeParse(await list({ pageSize: 1 }));
      if (!one.success) checks.push(check(lowered, false, "output does not follow the list shape"));
      else
        checks.push(
          check(lowered, one.data.items.length <= 1, `a page size of 1 returned ${one.data.items.length} items`),
        );
    }
  } catch {
    checks.push(check(lowered, false, failure()));
  }
  try {
    const seen = new Set<string>();
    let pageToken: string | undefined;
    let detail: string | undefined = `no last page within ${MAX_PAGES} pages`;
    for (let pages = 0; pages < MAX_PAGES; pages += 1) {
      const request = { pageSize: LIST_PAGE_SIZE_MAX, ...(pageToken === undefined ? {} : { pageToken }) };
      const parsed = anyPage.safeParse(await list(request));
      if (!parsed.success) {
        detail = "output does not follow the list shape";
        break;
      }
      const next = parsed.data.nextPageToken;
      if (next === undefined) {
        detail = undefined;
        break;
      }
      if (parsed.data.items.length === 0 || seen.has(next)) {
        detail = parsed.data.items.length === 0 ? "an empty page carries a nextPageToken" : "a nextPageToken repeats";
        break;
      }
      seen.add(next);
      pageToken = next;
    }
    checks.push(check(ends, detail === undefined, detail));
  } catch {
    checks.push(check(ends, false, failure()));
  }
  return { checks, hung };
}

/**
 * Runs the conformance checks of a studio port against a scripted fake and returns a report. Runner-agnostic: it
 * imports no test framework, never throws for a broken adapter and reports each failure as a named check.
 */
export async function runConformance(
  port: StudioSystemPort,
  fake: StudioFake = createStudioFake(),
  options: ConformanceOptions = {},
): Promise<ConformanceReport> {
  const { manifest, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const checks: ConformanceCheck[] = [...manifestChecks(manifest), ...capabilityChecks(port, manifest, CATALOGUE_IDS)];

  const scenarios: Scenario[] = [];
  for (const name of STUDIO_FAKE_SCENARIOS) {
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

  for (const name of STUDIO_FAKE_SCENARIOS) {
    const own = scenarios.filter((scenario) => scenario.name === name);
    const wrong = own.filter((scenario) => !mapsScenario(scenario, fake));
    checks.push(
      check(
        `testRead maps ${name}`,
        wrong.length === 0,
        wrong.map((scenario) => `${why(scenario)} for variant ${scenario.variant + 1}`).join("; "),
      ),
    );
  }
  const stuck = scenarios.filter((scenario) => scenario.timedOut).map(label);
  // The list subjects run here so that the timeout check covers them; their own checks are reported last.
  const lists: ConformanceCheck[] = [];
  const stuckLists: string[] = [];
  for (const subject of options.lists ?? []) {
    const outcome = await listChecks(subject, timeoutMs);
    lists.push(...outcome.checks);
    if (outcome.hung) stuckLists.push(`list ${subject.name}`);
  }
  checks.push(
    check(
      "testRead settles within the timeout",
      stuck.length === 0 && stuckLists.length === 0,
      `no answer after ${timeoutMs} ms for: ${[
        ...(stuck.length === 0 ? [] : [`${stuck[0]}; later variants not run`]),
        ...stuckLists,
      ].join("; ")}`,
    ),
  );
  const thrown = scenarios.filter((scenario) => scenario.threw).map(label);
  checks.push(check("testRead never throws", thrown.length === 0, `threw for: ${thrown.join(", ")}`));

  const leaking = scenarios.filter((scenario) => {
    const text = textOf(scenario.result);
    return text === undefined || fake.sensitive.some((value) => text.includes(value));
  });
  checks.push(
    check(
      "results carry no credential value",
      leaking.length === 0,
      `credential value or unserialisable result in: ${leaking.map(label).join(", ")}`,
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

  checks.push(...lists);

  return { passed: checks.every((entry) => entry.ok), checks };
}
