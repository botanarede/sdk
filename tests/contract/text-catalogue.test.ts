import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_TEXT_CATALOGUE, DEFAULT_TEXT_LOCALE, uiText } from "../../src/text/index.js";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return path === join("src", "text") ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const catalogueSource = readFileSync("src/text/index.ts", "utf8");
const declaredKeys = [...catalogueSource.matchAll(/^ {2}"(ui\.[\w.]+)":/gm)].map((match) => match[1]!);
const usedKeys = new Set(
  sourceFiles("src").flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/(?:uiText\(|DEFAULT_TEXT_CATALOGUE\[)\s*"(ui\.[\w.]+)"/g)].map(
      (match) => match[1]!,
    ),
  ),
);

describe("default text catalogue", () => {
  it("is a frozen English record with unique keys and non-empty values", () => {
    expect(DEFAULT_TEXT_LOCALE).toBe("en");
    expect(Object.isFrozen(DEFAULT_TEXT_CATALOGUE)).toBe(true);
    expect(declaredKeys).toEqual(Object.keys(DEFAULT_TEXT_CATALOGUE));
    expect(Object.values(DEFAULT_TEXT_CATALOGUE).filter((value) => value.trim() === "")).toEqual([]);
  });

  it("has every key the source uses and no unused key", () => {
    expect([...usedKeys].sort()).toEqual([...declaredKeys].sort());
  });

  it("returns the override or the default and fills in values", () => {
    expect(uiText("ui.dialog.close")).toBe("Close");
    expect(uiText("ui.dialog.close", { "ui.dialog.close": "Dismiss" })).toBe("Dismiss");
    expect(uiText("ui.carousel.position", undefined, { current: 2, total: 3 })).toBe("Slide 2 of 3");
    expect(uiText("ui.members.instagram", undefined, { name: "$& {name}" })).toBe("$& {name} on Instagram");
    expect(uiText("ui.media.play", undefined, {})).toBe("Play {title}");
  });
});
