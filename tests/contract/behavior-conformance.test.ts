/**
 * Conformance gate: every behaviour kind a built-in contract declares has a
 * static handler, and every declared interaction has a browser case. A new
 * component or behaviour therefore fails here until it is wired, instead of
 * shipping as a silent no-op. The browser case lists are read from the browser
 * test files, so this gate needs no browser and runs with the unit suite.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { V1_COMPONENT_CONTRACTS } from "../../src/registry/v1-contracts.js";
import { STATIC_BEHAVIOR_KINDS } from "../../src/behaviors/dispatch.js";
import { STATIC_BEHAVIOR_HANDLERS, checkBehaviorConformance } from "../../src/behaviors/static-handlers.js";
import { declaredInteractions, getCapabilityManifest } from "../../src/behaviors/capability-manifest.js";

const BROWSER_DIR = join(__dirname, "..", "browser");

/** Component names declared in a browser test file's exported `CASES` list. */
function declaredCases(file: string): string[] {
  const text = readFileSync(join(BROWSER_DIR, file), "utf8");
  const list = /export const CASES = \[([\s\S]*?)\] as const;/.exec(text);
  if (!list) throw new Error(`${file} does not export a CASES list`);
  return [...(list[1] ?? "").matchAll(/"([A-Za-z][A-Za-z0-9]*)"/g)].map((match) => match[1] ?? "");
}

describe("behaviour conformance gate", () => {
  it("gives every declared behaviour kind a static handler", () => {
    const result = checkBehaviorConformance(V1_COMPONENT_CONTRACTS);
    expect(
      result.missing,
      `Declared behaviours without a static handler: ${result.missing
        .map((entry) => `${entry.component} (${entry.kind})`)
        .join(", ")}`,
    ).toEqual([]);
    expect(result.ok).toBe(true);
    for (const kind of result.declaredKinds) expect(STATIC_BEHAVIOR_KINDS).toContain(kind);
    expect(Object.keys(STATIC_BEHAVIOR_HANDLERS).sort()).toEqual([...STATIC_BEHAVIOR_KINDS].sort());
  });

  it("keeps undeclared kinds explicitly handlerless", () => {
    const declared = new Set(checkBehaviorConformance(V1_COMPONENT_CONTRACTS).declaredKinds);
    for (const kind of ["dialog-open", "dialog-close", "fullscreen-media"] as const) {
      expect(declared.has(kind)).toBe(false);
      expect(STATIC_BEHAVIOR_HANDLERS[kind]).toBeUndefined();
    }
  });

  it("reads an absent manifest field as empty", () => {
    expect(getCapabilityManifest({ declaredBehaviors: [] })).toEqual({
      declaredBehaviors: [],
      interactions: [],
      motion: [],
    });
    expect(getCapabilityManifest(V1_COMPONENT_CONTRACTS.HeroCarousel!)).toEqual({
      declaredBehaviors: [],
      interactions: ["carousel"],
      motion: ["transition"],
    });
  });

  it("covers every declared interaction with a browser case", () => {
    const cases = new Set([...declaredCases("interactions.test.ts"), ...declaredCases("dispatch.test.ts")]);
    const missing = declaredInteractions(V1_COMPONENT_CONTRACTS).filter((entry) => !cases.has(entry.component));
    expect(
      missing,
      `Declared interactions without a browser case; add one and name the component in CASES: ${missing
        .map((entry) => `${entry.component} (${entry.interaction})`)
        .join(", ")}`,
    ).toEqual([]);
  });

  it("covers every declaring component with a dispatch browser case", () => {
    const cases = new Set(declaredCases("dispatch.test.ts"));
    const declaring = Object.entries(V1_COMPONENT_CONTRACTS)
      .filter(([, contract]) => contract.declaredBehaviors.length > 0)
      .map(([name]) => name);
    expect(declaring.length).toBeGreaterThan(0);
    for (const name of declaring)
      expect(cases.has(name), `${name} declares a behaviour but has no dispatch case`).toBe(true);
  });
});
