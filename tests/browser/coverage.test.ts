/**
 * Coverage gate for the interaction browser tests: every component whose
 * capability manifest declares an interaction must have a browser case, named
 * in the `CASES` list of `interactions.test.ts` or `dispatch.test.ts`. The
 * manifest replaces the old state scan: declaring the interaction is what
 * creates the obligation, so a new interactive component fails this test until
 * a browser case covers it. The lists are read from the test file text, so this
 * gate needs no browser and no built release; the same check runs with the unit
 * suite in `tests/contract/behavior-conformance.test.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { V1_COMPONENT_CONTRACTS } from "../../src/registry/v1-contracts.js";
import { declaredInteractions } from "../../src/behaviors/capability-manifest.js";

/** Component names declared in a browser test file's exported `CASES` list. */
function declaredCases(file: string): string[] {
  const text = readFileSync(join(__dirname, file), "utf8");
  const list = /export const CASES = \[([\s\S]*?)\] as const;/.exec(text);
  if (!list) throw new Error(`${file} does not export a CASES list`);
  return [...(list[1] ?? "").matchAll(/"([A-Za-z][A-Za-z0-9]*)"/g)].map((match) => match[1] ?? "");
}

describe("interaction coverage gate", () => {
  it("declares unique, non-empty CASES lists", () => {
    for (const file of ["interactions.test.ts", "dispatch.test.ts"]) {
      const cases = declaredCases(file);
      expect(cases.length).toBeGreaterThan(0);
      expect(new Set(cases).size).toBe(cases.length);
    }
  });

  it("covers every declared interaction in the capability manifests", () => {
    const cases = new Set([...declaredCases("interactions.test.ts"), ...declaredCases("dispatch.test.ts")]);
    const missing = declaredInteractions(V1_COMPONENT_CONTRACTS)
      .filter((entry) => !cases.has(entry.component))
      .map((entry) => `${entry.component} (${entry.interaction})`);
    expect(
      missing,
      `Declared interactions without a browser interaction case; add one and name the component in CASES: ${missing.join(", ")}`,
    ).toEqual([]);
  });
});
