/**
 * Coverage gate for the interaction browser tests: every component in `src/components` that holds
 * state (`useState`/`useReducer`) must have a case in `interactions.test.ts`, named in its exported
 * `CASES` list. A new stateful component therefore fails this test until a browser case covers it,
 * instead of silently shipping unexercised. The list is read from the interactions file text, so this
 * gate needs no browser and no built release.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const COMPONENTS_DIR = join(ROOT, "src", "components");
const INTERACTIONS_FILE = join(__dirname, "interactions.test.ts");

/** Component names declared in the `CASES` list of the interactions test. */
function declaredCases(): string[] {
  const text = readFileSync(INTERACTIONS_FILE, "utf8");
  const list = /export const CASES = \[([\s\S]*?)\] as const;/.exec(text);
  if (!list) throw new Error("interactions.test.ts does not export a CASES list");
  return [...(list[1] ?? "").matchAll(/"([A-Za-z][A-Za-z0-9]*)"/g)].map((match) => match[1] ?? "");
}

/** Every `.ts`/`.tsx` file under `src/components`, recursively. */
function componentFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return componentFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/**
 * Stateful components by file: a file using `useState`/`useReducer` maps to its exported PascalCase
 * component names. A stateful file exporting no such component is reported under its own path, so it
 * cannot slip past the gate unnamed.
 */
function statefulComponents(): Map<string, string[]> {
  const byFile = new Map<string, string[]>();
  for (const file of componentFiles(COMPONENTS_DIR)) {
    const text = readFileSync(file, "utf8");
    if (!/\buse(State|Reducer)\b/.test(text)) continue;
    const names = [...text.matchAll(/export function ([A-Z][A-Za-z0-9]*)/g)].map((match) => match[1] ?? "");
    const path = relative(ROOT, file);
    byFile.set(path, names.length > 0 ? names : [`<unnamed stateful component in ${path}>`]);
  }
  return byFile;
}

describe("interaction coverage gate", () => {
  it("declares a unique, non-empty CASES list", () => {
    const cases = declaredCases();
    expect(cases.length).toBeGreaterThan(0);
    expect(new Set(cases).size).toBe(cases.length);
  });

  it("covers every stateful component in src/components", () => {
    const cases = new Set(declaredCases());
    const missing: string[] = [];
    for (const [file, names] of statefulComponents()) {
      for (const name of names) {
        if (!cases.has(name)) missing.push(`${name} (${file})`);
      }
    }
    expect(
      missing,
      `Stateful components without a browser interaction case; add one to interactions.test.ts and name it in CASES: ${missing.join(", ")}`,
    ).toEqual([]);
  });
});
