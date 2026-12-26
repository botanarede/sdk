import { readdir, readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const COMPONENTS_DIR = resolve("src/react/components");

const PATTERNS = {
  "key-compare": /\.key\s*[!=]==?/,
  timer: /\bset(Interval|Timeout)\(/,
  listener: /\baddEventListener\(/,
} as const;

type PatternName = keyof typeof PATTERNS;

// Existing code before the authoring standard; remove an entry when the file moves to a controller;
// an entry may move with its code to a new file, but the total never grows.
const ALLOWED: Readonly<Record<string, readonly ("key-compare" | "timer" | "listener")[]>> = {
  "contact-section-connected.tsx": ["timer"],
  "contact-section.tsx": ["timer"],
  "contact-tabs-advanced.tsx": ["key-compare", "listener"],
  "contact-tabs.tsx": ["key-compare", "listener"],
  "hero-carousel.tsx": ["key-compare"],
  "menu-display.tsx": ["key-compare"],
  "menu-list.tsx": ["key-compare"],
  "section-dialog.tsx": ["listener"],
};

async function listTsFiles(): Promise<string[]> {
  const entries = await readdir(COMPONENTS_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")))
    .map((entry) => resolve(COMPONENTS_DIR, entry.name));
}

describe("component authoring standard", () => {
  it("allows key comparisons, timers and DOM listeners only in listed files", async () => {
    const violations: string[] = [];

    for (const file of await listTsFiles()) {
      const source = await readFile(file, "utf8");
      const allowed = ALLOWED[basename(file)] ?? [];

      for (const [name, pattern] of Object.entries(PATTERNS) as [PatternName, RegExp][]) {
        if (pattern.test(source) && !allowed.includes(name)) {
          violations.push(`${basename(file)}: ${name}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("keeps the allow-list shrink-only", async () => {
    const stalePairs: string[] = [];

    for (const [fileName, patternNames] of Object.entries(ALLOWED)) {
      const source = await readFile(resolve(COMPONENTS_DIR, fileName), "utf8").catch(() => null);

      for (const name of patternNames) {
        if (source === null || !PATTERNS[name].test(source)) {
          stalePairs.push(`${fileName}: ${name}`);
        }
      }
    }

    expect(stalePairs).toEqual([]);
  });
});
