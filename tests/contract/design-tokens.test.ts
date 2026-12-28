import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DESIGN_TOKEN_NAMES,
  DesignPatchSchema,
  MAX_DESIGN_ALIAS_DEPTH,
  exportDesignTokens,
  importDesignTokens,
  type DesignPatch,
  type DesignProblemCode,
  type DesignTokensImportResult,
} from "../../src/design/index.js";

const goldenText = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "design", "golden-theme.tokens.json"),
  "utf8",
);

function patchOf(result: DesignTokensImportResult): DesignPatch {
  if (!("patch" in result)) throw new Error(JSON.stringify(result.problems));
  return result.patch;
}

function expectRefused(input: unknown, code: DesignProblemCode) {
  const result = importDesignTokens(input);
  expect(result).not.toHaveProperty("patch");
  expect("problems" in result && result.problems.map((entry) => entry.code)).toContain(code);
}

const theme = (tokens: Record<string, unknown>) => ({ theme: tokens });
const color = (value: unknown) => ({ $type: "color", $value: value });
const values = (patch: DesignPatch) =>
  Object.fromEntries(patch.operations.map((op) => (op.op === "theme.setToken" ? [op.token, op.value] : [op.op, ""])));

describe("DTCG design tokens", () => {
  it("round-trips the golden byte-identical through a DesignPatch", () => {
    const patch = patchOf(importDesignTokens(JSON.parse(goldenText)));
    expect(DesignPatchSchema.parse(patch)).toEqual(patch);
    expect(patch.operations).toHaveLength(14);
    expect(values(patch)).toMatchObject({
      bg: "#ffffff",
      textMuted: "rgb(31 36 48 / 70%)",
      navActive: "#0b6e4f80",
      fontHeading: "Example Serif, serif",
    });
    expect(exportDesignTokens(patch)).toBe(goldenText);
    expect(exportDesignTokens({ operations: [...patch.operations].reverse() })).toBe(goldenText);
  });

  it("normalises hex spellings, keeps the last operation and ignores content operations", () => {
    const text = exportDesignTokens({
      operations: [
        { op: "theme.setToken", token: "bg", value: "#000" },
        { op: "theme.setToken", token: "bg", value: "#FFF" },
        { op: "section.setProps", pageId: "home", sectionId: "intro", props: {} },
      ],
    });
    expect(values(patchOf(importDesignTokens(JSON.parse(text))))).toEqual({ bg: "#ffffff" });
    expect(DESIGN_TOKEN_NAMES).toContain("fontBody");
  });

  it("resolves aliases, inherited types and hex strings", () => {
    const patch = patchOf(
      importDesignTokens({
        theme: {
          $type: "color",
          bg: { $value: "#abcd" },
          surface: { $value: "{theme.bg}" },
          fontBody: { $type: "fontFamily", $value: "Example Sans" },
          fontHeading: { $type: "fontFamily", $value: "{theme.fontBody}" },
        },
      }),
    );
    expect(values(patch)).toEqual({
      bg: "#aabbccdd",
      surface: "#aabbccdd",
      fontHeading: "Example Sans",
      fontBody: "Example Sans",
    });
  });

  it("refuses unsafe values, unknown names and broken aliases with a reason code", () => {
    expectRefused(theme({ bg: color("url(https://example.invalid/x)") }), "INVALID_TOKEN_VALUE");
    expectRefused(
      { theme: {}, $extensions: { "dev.botanarede.sdk": { css: { bg: "url(x)" } } } },
      "INVALID_TOKEN_VALUE",
    );
    expectRefused(theme({ fontBody: { $type: "fontFamily", $value: ["url(x)"] } }), "INVALID_TOKEN_VALUE");
    expectRefused(theme({ fontBody: { $type: "fontFamily", $value: ["serif", "Example"] } }), "INVALID_TOKEN_VALUE");
    expectRefused(theme({ brand: color("#fff") }), "UNKNOWN_TOKEN");
    expectRefused({ palette: {} }, "UNKNOWN_TOKEN");
    expectRefused(JSON.parse('{"theme":{"__proto__":{"$value":"#fff"}}}'), "UNKNOWN_TOKEN");
    expectRefused(theme({ bg: color("{theme.surface}"), surface: color("{theme.bg}") }), "CIRCULAR_ALIAS");
    expectRefused(theme({ bg: color("{theme.bg}") }), "CIRCULAR_ALIAS");
    expectRefused(theme({ bg: color("{theme.text}") }), "MISSING_TARGET");
    expectRefused(theme({ bg: color("{theme.fontBody}"), fontBody: { $type: "fontFamily" } }), "INVALID_TOKEN_VALUE");
    expectRefused(theme({ bg: color({ colorSpace: "oklch", components: [1, 0, 0] }) }), "INVALID_TOKEN_VALUE");
    expectRefused(null, "INVALID_INPUT");
  });

  it("caps the alias depth", () => {
    const chain = (length: number) => {
      const names = DESIGN_TOKEN_NAMES.slice(0, length + 1);
      return theme(
        Object.fromEntries(
          names.map((name, index) => [name, color(index === length ? "#fff" : `{theme.${names[index + 1]}}`)]),
        ),
      );
    };
    expect(importDesignTokens(chain(MAX_DESIGN_ALIAS_DEPTH))).toHaveProperty("patch");
    expectRefused(chain(MAX_DESIGN_ALIAS_DEPTH + 1), "TOO_DEEP");
  });
});
