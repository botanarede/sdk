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
}

/** A host never follows more than this many pages in a check; a list that does not end by then is broken. */
const MAX_PAGES = 1000;

// A single leading slash, then no whitespace, fragment or backslash (URL parsing reads a backslash as a slash).
const PATH_ONLY = /^\/(?![/\\])[^\s#\\]*$/;

const CATALOGUE_IDS: ReadonlySet<string> = new Set(STUDIO_CAPABILITIES.map((entry) => entry.id));

const check = (name: string, ok: boolean, detail?: string): ConformanceCheck =>
  detail === undefined || ok ? { name, ok } : { name, ok, detail };

function duplicates(ids: readonly string[]): string[] {
  return ids.filter((id, index) => ids.indexOf(id) !== index);
}

interface Scenario {
  readonly name: StudioFakeScenario;
  readonly variant: number;
  readonly threw: boolean;
  readonly result: unknown;
  readonly paths: readonly string[];
}

async function runScenario(
  port: StudioSystemPort,
  fake: StudioFake,
  name: StudioFakeScenario,
  variant: number,
  manifest?: ConnectorManifest,
) {
  fake.script(name, variant);
  let threw = false;
  let result: unknown;
  try {
    result = await port.testRead(fake.context(manifest));
  } catch {
    threw = true;
  }
  return { name, variant, threw, result, paths: fake.calls.map((call) => call.path) } satisfies Scenario;
}

/** The result is exactly `{ kind }` or, for a good read, `{ kind: "ok", count }`: nothing else rides along. */
function mapsScenario(scenario: Scenario, fake: StudioFake): boolean {
  if (scenario.threw || typeof scenario.result !== "object" || scenario.result === null) return false;
  const result = scenario.result as { kind?: unknown; count?: unknown };
  const keys = Object.keys(scenario.result).sort().join(",");
  if (scenario.name !== "ok") return result.kind === scenario.name && keys === "kind";
  return result.kind === "ok" && result.count === fake.expectedCount && keys === "count,kind";
}

/** The JSON text of a result, or `undefined` when it cannot be serialised. */
function textOf(value: unknown): string | undefined {
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return undefined;
  }
}

const anyPage = listOutputSchema(z.unknown());

async function listChecks(subject: ConformanceListSubject): Promise<ConformanceCheck[]> {
  const lowered = `list ${subject.name} lowers a page size above ${LIST_PAGE_SIZE_MAX}`;
  const ends = `list ${subject.name} gives the last page no nextPageToken`;
  const checks: ConformanceCheck[] = [];
  try {
    const page = anyPage.safeParse(await subject.list({ pageSize: LIST_PAGE_SIZE_MAX * 10 }));
    if (!page.success) checks.push(check(lowered, false, "output does not follow the list shape"));
    else
      checks.push(
        check(lowered, page.data.items.length <= LIST_PAGE_SIZE_MAX, `${page.data.items.length} items returned`),
      );
  } catch {
    checks.push(check(lowered, false, "list threw"));
  }
  try {
    const seen = new Set<string>();
    let pageToken: string | undefined;
    let detail: string | undefined = `no last page within ${MAX_PAGES} pages`;
    for (let pages = 0; pages < MAX_PAGES; pages += 1) {
      const request = { pageSize: LIST_PAGE_SIZE_MAX, ...(pageToken === undefined ? {} : { pageToken }) };
      const parsed = anyPage.safeParse(await subject.list(request));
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
    checks.push(check(ends, false, "list threw"));
  }
  return checks;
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
  const { manifest } = options;
  const checks: ConformanceCheck[] = [];

  const parsed = manifest === undefined ? undefined : ConnectorManifestSchema.safeParse(manifest);
  checks.push(
    check(
      "manifest is valid",
      parsed?.success === true,
      parsed === undefined
        ? "no manifest supplied"
        : parsed.success
          ? undefined
          : parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("; "),
    ),
  );
  checks.push(
    check(
      "contract version matches",
      manifest?.contract === CONNECTOR_CONTRACT_VERSION,
      manifest === undefined
        ? "no manifest supplied"
        : `declared ${manifest.contract}, expected ${CONNECTOR_CONTRACT_VERSION}`,
    ),
  );

  let declared: string[] = [];
  let listed = true;
  try {
    declared = [...port.capabilities()];
  } catch {
    listed = false;
  }
  const unknown = [...new Set([...declared, ...(manifest?.capabilities ?? [])])].filter((id) => !CATALOGUE_IDS.has(id));
  checks.push(
    check(
      "capabilities are in the catalogue",
      listed && unknown.length === 0,
      listed ? `not in the catalogue: ${unknown.join(", ")}` : "capabilities() threw",
    ),
  );
  const manifestIds = manifest?.capabilities ?? [];
  const sameIds = declared.length === manifestIds.length && declared.every((id) => manifestIds.includes(id));
  checks.push(
    check(
      "port and manifest declare the same capabilities",
      manifest !== undefined && sameIds,
      manifest === undefined ? "no manifest supplied" : "capabilities() differs from the manifest",
    ),
  );
  const repeated = duplicates(declared);
  checks.push(check("capabilities have no duplicate id", repeated.length === 0, `duplicate: ${repeated.join(", ")}`));

  const scenarios: Scenario[] = [];
  for (const name of STUDIO_FAKE_SCENARIOS) {
    for (let variant = 0; variant < fake.variants(name); variant += 1) {
      scenarios.push(await runScenario(port, fake, name, variant, manifest));
    }
  }
  const label = (scenario: Scenario) => `${scenario.name} (variant ${scenario.variant + 1})`;

  for (const name of STUDIO_FAKE_SCENARIOS) {
    const own = scenarios.filter((scenario) => scenario.name === name);
    const wrong = own.filter((scenario) => !mapsScenario(scenario, fake));
    checks.push(
      check(
        `testRead maps ${name}`,
        wrong.length === 0,
        wrong
          .map((scenario) => `${scenario.threw ? "threw" : "unexpected result"} for variant ${scenario.variant + 1}`)
          .join("; "),
      ),
    );
  }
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

  for (const subject of options.lists ?? []) checks.push(...(await listChecks(subject)));

  return { passed: checks.every((entry) => entry.ok), checks };
}
