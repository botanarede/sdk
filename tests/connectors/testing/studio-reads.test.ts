import { describe, expect, it } from "vitest";
import {
  STUDIO_PLAN_PERIODS,
  StudioListSessionsInputSchema,
  StudioPlanSchema,
  StudioSessionSchema,
  splitSessionWindows,
} from "../../../src/connectors/index.js";
import type { StudioListResult, StudioPlan, StudioSession, StudioSystemPort } from "../../../src/connectors/index.js";
import { createStudioFake, runConformance } from "../../../src/connectors/testing/index.js";
import { referenceManifest, referencePort } from "./reference-port.js";

const session = (n: number): StudioSession => ({
  id: `session-${n}`,
  startsAt: "2030-01-01T09:00:00.000Z",
  endsAt: "2030-01-01T10:00:00.000Z",
  name: "Synthetic class",
  capacity: 10,
  occupied: 4,
  available: 6,
});
const plan = (n: number): StudioPlan => ({
  id: `plan-${n}`,
  name: "Synthetic plan",
  amount: 12000,
  currency: "USD",
  period: "month",
});

/** Maps the reference fake's `/items` read to typed rows; any non-2xx answer maps to a code. */
async function read<T>(
  fetch: (path: string) => Promise<{ kind: string; status?: number; body?: unknown }>,
  rows: (n: number) => T,
): Promise<StudioListResult<T>> {
  // The fake's default shape: a login answer first, then the list.
  const login = await fetch("/session");
  const answer = login.kind === "ok" && login.status === 200 ? await fetch("/items") : login;
  if (answer.kind === "invalid" || answer.kind === "ok") {
    const status = answer.status ?? 0;
    if (status === 403) return { kind: "permission_denied" };
    if (status === 401) return { kind: "invalid_key" };
    if (status === 422) return { kind: "invalid_key_format" };
    if (status === 429) return { kind: "rate_limited" };
    if (status >= 500) return { kind: "unreachable" };
    if (status !== 200) return { kind: "provider_error" };
    const items = (answer.body as { items?: unknown[] } | null)?.items;
    return Array.isArray(items)
      ? { kind: "ok", items: items.map((_, index) => rows(index + 1)) }
      : { kind: "provider_error" };
  }
  return { kind: answer.kind === "too_large" ? "provider_error" : "unreachable" };
}

const manifest = { ...referenceManifest, capabilities: ["studio.sessions.list", "studio.plans.list"] };
const readingPort: StudioSystemPort = {
  ...referencePort,
  capabilities: () => ["studio.sessions.list", "studio.plans.list"],
  listSessions: (context) => read((path) => context.fetch(path), session),
  listPlans: (context) => read((path) => context.fetch(path), plan),
};

const failed = (report: Awaited<ReturnType<typeof runConformance>>) =>
  report.checks.filter((c) => !c.ok).map((c) => c.name);

describe("studio list reads", () => {
  it("passes the kit with correct reads and adds the read checks", async () => {
    const report = await runConformance(readingPort, createStudioFake(), { manifest });
    expect(failed(report)).toEqual([]);
    expect(report.checks.map((c) => c.name)).toEqual(
      expect.arrayContaining([
        "listSessions maps every scenario",
        "listPlans maps every scenario",
        "listSessions results carry no credential value",
        "listPlans results carry no credential value",
      ]),
    );
  });

  it("adds no read check for a port without the reads", async () => {
    const report = await runConformance(referencePort, createStudioFake(), { manifest });
    expect(report.checks.some((c) => c.name.startsWith("listSessions"))).toBe(false);
  });

  it("fails a read that answers permission_denied as invalid_key", async () => {
    const wrong: StudioSystemPort = {
      ...readingPort,
      listPlans: async (context) => {
        const result = await read((path) => context.fetch(path), plan);
        return result.kind === "permission_denied" ? { kind: "invalid_key" } : result;
      },
    };
    const report = await runConformance(wrong, createStudioFake(), { manifest });
    expect(failed(report)).toEqual(["listPlans maps every scenario"]);
  });

  it("fails a row outside the typed shape", async () => {
    const wrong: StudioSystemPort = {
      ...readingPort,
      listSessions: async (context) => {
        const result = await read((path) => context.fetch(path), session);
        return result.kind === "ok"
          ? { ...result, items: result.items.map((row) => ({ ...row, extra: "x" })) }
          : result;
      },
    };
    const report = await runConformance(wrong, createStudioFake(), { manifest });
    expect(failed(report)).toEqual(["listSessions maps every scenario"]);
  });

  it("fails a read that throws or never settles", async () => {
    const throwing: StudioSystemPort = { ...readingPort, listPlans: () => Promise.reject(new Error("synthetic")) };
    expect(failed(await runConformance(throwing, createStudioFake(), { manifest }))).toContain(
      "listPlans maps every scenario",
    );
  });
});

describe("page and declaration checks", () => {
  const pageWith = (extra: Record<string, unknown>): StudioSystemPort => ({
    ...readingPort,
    listPlans: async (context) => {
      const result = await read((path) => context.fetch(path), plan);
      return result.kind === "ok" ? ({ ...result, ...extra } as StudioListResult<StudioPlan>) : result;
    },
  });
  it.each([
    [{ nextPageToken: { raw: "provider text" } }],
    [{ nextPageToken: "" }],
    [{ totalSize: "provider text" }],
    [{ items: new Array(3) }],
  ])("fails a malformed page %j", async (extra) => {
    const report = await runConformance(pageWith(extra), createStudioFake(), { manifest });
    expect(failed(report)).toEqual(["listPlans maps every scenario"]);
  });

  it("fails a read the port does not declare", async () => {
    const undeclared: StudioSystemPort = { ...readingPort, capabilities: () => ["studio.sessions.list"] };
    const report = await runConformance(undeclared, createStudioFake(), {
      manifest: { ...manifest, capabilities: ["studio.sessions.list"] },
    });
    expect(failed(report)).toEqual(["listPlans is declared as studio.plans.list"]);
  });
});

describe("studio row schemas", () => {
  it("accepts the typed rows and refuses extra keys, bad ids, control characters and non-integer money", () => {
    expect(StudioSessionSchema.safeParse(session(1)).success).toBe(true);
    expect(StudioPlanSchema.safeParse(plan(1)).success).toBe(true);
    expect(StudioSessionSchema.safeParse({ ...session(1), email: "x" }).success).toBe(false);
    expect(StudioSessionSchema.safeParse({ ...session(1), id: "" }).success).toBe(false);
    expect(StudioSessionSchema.safeParse({ ...session(1), id: "a\nb" }).success).toBe(false);
    expect(
      StudioListSessionsInputSchema.safeParse({ from: "2030-01-02T00:00:00Z", to: "2030-01-01T00:00:00Z" }).success,
    ).toBe(false);
    expect(StudioSessionSchema.safeParse({ ...session(1), name: "a\nb" }).success).toBe(false);
    expect(StudioSessionSchema.safeParse({ ...session(1), name: "a".repeat(81) }).success).toBe(false);
    expect(StudioSessionSchema.safeParse({ ...session(1), startsAt: "tomorrow" }).success).toBe(false);
    expect(StudioPlanSchema.safeParse({ ...plan(1), amount: 12.5 }).success).toBe(false);
    expect(StudioPlanSchema.safeParse({ ...plan(1), currency: "usd" }).success).toBe(false);
    expect(StudioPlanSchema.safeParse({ ...plan(1), period: "decade" }).success).toBe(false);
    for (const period of STUDIO_PLAN_PERIODS)
      expect(StudioPlanSchema.safeParse({ ...plan(1), period }).success).toBe(true);
  });
});

describe("splitSessionWindows", () => {
  it("keeps a range of 7 days or less whole and splits a longer one into windows of at most 7 days", () => {
    expect(splitSessionWindows("2030-01-01T00:00:00.000Z", "2030-01-08T00:00:00.000Z")).toHaveLength(1);
    const windows = splitSessionWindows("2030-01-01T00:00:00.000Z", "2030-01-16T00:00:00.000Z");
    expect(windows).toEqual([
      { from: "2030-01-01T00:00:00.000Z", to: "2030-01-08T00:00:00.000Z" },
      { from: "2030-01-08T00:00:00.000Z", to: "2030-01-15T00:00:00.000Z" },
      { from: "2030-01-15T00:00:00.000Z", to: "2030-01-16T00:00:00.000Z" },
    ]);
  });

  it("gives no window for an empty or reversed range", () => {
    expect(splitSessionWindows("2030-01-02T00:00:00.000Z", "2030-01-02T00:00:00.000Z")).toEqual([]);
    expect(splitSessionWindows("2030-01-03T00:00:00.000Z", "2030-01-02T00:00:00.000Z")).toEqual([]);
  });
});
