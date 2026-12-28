import { describe, expect, it } from "vitest";
import { AGENT_TOOL_CATALOGUE } from "../../src/agent-tools/index.js";
import {
  AGENT_TOOL_TOKEN_NAMES,
  SectionSetPropsInputSchema,
  ThemeSetTokenInputSchema,
} from "../../src/agent-tools/design-mirror.js";
import { LocaleSchema } from "../../src/agent-tools/schemas.js";
import {
  DESIGN_PATCH_EXAMPLE,
  DESIGN_TOKEN_NAMES,
  SectionSetPropsOperationSchema,
  ThemeSetTokenOperationSchema,
} from "../../src/design/index.js";
import { TEXT_LOCALE_PATTERN } from "../../src/schema/text-catalogue.js";

describe("agent tool parity", () => {
  it("mirrors the token names and operation fields of the design patch", () => {
    expect(AGENT_TOOL_TOKEN_NAMES).toEqual(DESIGN_TOKEN_NAMES);
    expect(Object.keys(SectionSetPropsInputSchema.shape)).toEqual(Object.keys(SectionSetPropsOperationSchema.shape));
    expect(Object.keys(ThemeSetTokenInputSchema.shape)).toEqual(Object.keys(ThemeSetTokenOperationSchema.shape));
  });

  it("accepts every operation of the design patch example", () => {
    for (const operation of DESIGN_PATCH_EXAMPLE.operations) {
      const name = operation.op === "theme.setToken" ? "theme.draft.set" : "page.draft.patch";
      const tool = AGENT_TOOL_CATALOGUE.find((entry) => entry.name === name)!;
      expect(tool.input.safeParse({ expectedVersion: 0, operations: [operation] }).error).toBeUndefined();
    }
  });

  it("accepts the same language tags as the site document", () => {
    for (const tag of ["en", "pt-BR", "zh-Hant-TW", "e", "en_US"]) {
      expect(LocaleSchema.safeParse(tag).success).toBe(TEXT_LOCALE_PATTERN.test(tag));
    }
  });
});
