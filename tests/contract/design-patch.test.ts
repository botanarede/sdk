import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DESIGN_PATCH_OPERATION_NAMES,
  DESIGN_SOURCE_CONTRACT_VERSION,
  DesignPatchSchema,
  STRUCTURED_TREE_ADAPTER_ID,
  createStructuredTreeDesignSourceAdapter,
  structuredTreeDesignSourceAdapter,
  type DesignProblemCode,
  type DesignSourceAdapter,
} from "../../src/design/index.js";
import { describeRegistry } from "../../src/registry/index.js";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "design");
const readFixture = (name: string): unknown => JSON.parse(readFileSync(join(fixtures, name), "utf8"));
const goldenTree = readFixture("golden-tree.json");
const goldenPatch = readFixture("golden-patch.json");
const context = { pageId: "home", sectionId: "intro", manifest: describeRegistry() };

function expectRefused(result: ReturnType<DesignSourceAdapter["translate"]>, code: DesignProblemCode) {
  expect(result).toHaveProperty("refused", true);
  if (!("refused" in result)) throw new Error("expected a refusal");
  expect(result.problems.some((entry) => entry.code === code)).toBe(true);
  expect(result.problems.every((entry) => entry.path.length > 0 && entry.message.length > 0)).toBe(true);
}

describe("DesignPatch", () => {
  it("accepts the golden patch with only the two declared operations", () => {
    const parsed = DesignPatchSchema.parse(goldenPatch);
    expect(parsed).toEqual(goldenPatch);
    expect(DESIGN_PATCH_OPERATION_NAMES).toEqual(["theme.setToken", "section.setProps"]);
    expect(parsed.operations.map((operation) => operation.op)).toEqual(["theme.setToken", "section.setProps"]);
  });

  it("is strict about operation keys and closed operation names", () => {
    expect(
      DesignPatchSchema.safeParse({
        operations: [{ op: "theme.setToken", token: "bg", value: "#fff", extra: true }],
      }).success,
    ).toBe(false);
    expect(
      DesignPatchSchema.safeParse({
        operations: [{ op: "section.add", pageId: "home", sectionId: "intro", props: {} }],
      }).success,
    ).toBe(false);
    expect(DesignPatchSchema.safeParse({ operations: [], extra: true }).success).toBe(false);
  });

  it("closes token names and rejects unsafe patch values", () => {
    expect(
      DesignPatchSchema.safeParse({
        operations: [{ op: "theme.setToken", token: "not-a-token", value: "#fff" }],
      }).success,
    ).toBe(false);
    expect(
      DesignPatchSchema.safeParse({
        operations: [{ op: "theme.setToken", token: "bg", value: "url(https://example.invalid/x)" }],
      }).success,
    ).toBe(false);
    for (const props of [
      { heading: "<script>alert(1)</script>" },
      { style: "color: red;" },
      { binding: { type: "collection", path: "private" } },
      { route: "/private" },
    ]) {
      expect(
        DesignPatchSchema.safeParse({
          operations: [{ op: "section.setProps", pageId: "home", sectionId: "intro", props }],
        }).success,
      ).toBe(false);
    }
  });
});

describe("structured-tree adapter", () => {
  it("has the neutral id and integer contract version", () => {
    expect(structuredTreeDesignSourceAdapter.id).toBe(STRUCTURED_TREE_ADAPTER_ID);
    expect(STRUCTURED_TREE_ADAPTER_ID).toMatch(/^[a-z][a-z0-9-]+$/);
    expect(structuredTreeDesignSourceAdapter.contractVersion).toBe(DESIGN_SOURCE_CONTRACT_VERSION);
    expect(Number.isInteger(structuredTreeDesignSourceAdapter.contractVersion)).toBe(true);
  });

  it("translates the golden tree into a section operation and fidelity report", () => {
    const result = structuredTreeDesignSourceAdapter.translate(goldenTree, context);
    expect(result).not.toHaveProperty("refused");
    if ("refused" in result) throw new Error("golden tree was refused");
    expect(result.patch).toEqual({
      operations: [
        {
          op: "section.setProps",
          pageId: "home",
          sectionId: "intro",
          props: {
            heading: "Synthetic heading",
            paragraphs: ["A synthetic paragraph for the adapter."],
            imagePosition: "left",
          },
        },
      ],
    });
    expect(result.report).toEqual({
      manifestVersion: describeRegistry().version,
      mapped: 1,
      lossy: [],
      refused: [],
    });
  });

  it("uses context-provided manifest version", () => {
    const result = createStructuredTreeDesignSourceAdapter().translate(goldenTree, {
      ...context,
      manifestVersion: "synthetic-manifest",
    });
    if ("refused" in result) throw new Error("golden tree was refused");
    expect(result.report.manifestVersion).toBe("synthetic-manifest");
  });

  it.each([
    ["hostile/script.json", "UNSAFE_CONTENT"],
    ["hostile/style-string.json", "UNSAFE_STYLE"],
    ["hostile/unknown-key.json", "UNKNOWN_NODE_KEY"],
    ["hostile/undeclared-prop.json", "UNDECLARED_PROP"],
    ["hostile/bad-href.json", "INVALID_HREF"],
    ["hostile/oversize.json", "TOO_LARGE"],
    ["hostile/over-depth.json", "TOO_DEEP"],
  ] as const)("refuses %s with %s", (fixture, code) => {
    const result = structuredTreeDesignSourceAdapter.translate(readFixture(fixture), context);
    expectRefused(result, code);
  });

  it("never throws for cyclic, non-JSON or missing input", () => {
    const cyclic: Record<string, unknown> = { type: "TextMedia", props: {} };
    (cyclic.props as Record<string, unknown>).self = cyclic;
    expectRefused(structuredTreeDesignSourceAdapter.translate(cyclic, context), "TOO_DEEP");
    expectRefused(
      structuredTreeDesignSourceAdapter.translate({ type: "TextMedia", props: { heading: 1n } }, context),
      "INVALID_PROP",
    );
    expectRefused(structuredTreeDesignSourceAdapter.translate(undefined, context), "INVALID_PROP");
    expectRefused(
      structuredTreeDesignSourceAdapter.translate({ type: "NoSuchComponent", props: {} }, context),
      "UNKNOWN_COMPONENT",
    );
  });

  it("refuses a node with no page/section target", () => {
    const result = structuredTreeDesignSourceAdapter.translate(goldenTree, { manifest: describeRegistry() });
    expectRefused(result, "MISSING_TARGET");
  });
});
