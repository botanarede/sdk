/**
 * Tests for the declaration schema.
 */
import { describe, expect, it } from "vitest";
import { DeclarationSchema, DeclarationSetSchema, InputSchemaSchema } from "../../src/schema/declarations.js";

function validSubmitFormDeclaration(): unknown {
  return {
    name: "reservation",
    description: "Lunch reservation",
    input: {
      type: "object",
      properties: {
        guestName: {
          fieldType: "text",
          label: "Guest name",
          description: "Full name of the guest making the reservation",
          minLength: 1,
          maxLength: 80,
        },
        partySize: { fieldType: "number", label: "Party size", minimum: 1, maximum: 20 },
        date: { fieldType: "date", label: "Date" },
        time: { fieldType: "time", label: "Time" },
        table: { fieldType: "select", label: "Table", options: ["window", "patio"] },
        notes: { fieldType: "textarea", label: "Notes" },
        newsletter: { fieldType: "switch", label: "Subscribe to newsletter" },
      },
      required: ["guestName", "partySize", "date"],
    },
    operation: { kind: "submit-form", table: "reservations", mailType: "reservation" },
    requiresConfirmation: false,
  };
}

describe("DeclarationSchema", () => {
  it("parses a valid submit-form declaration with every supported field type", () => {
    const result = DeclarationSchema.safeParse(validSubmitFormDeclaration());
    expect(result.success).toBe(true);
  });

  it("preserves field insertion order in `properties` (order requirement)", () => {
    const parsed = DeclarationSchema.parse(validSubmitFormDeclaration());
    expect(Object.keys(parsed.input.properties)).toEqual([
      "guestName",
      "partySize",
      "date",
      "time",
      "table",
      "notes",
      "newsletter",
    ]);
  });

  it("defaults requiresConfirmation to false when omitted", () => {
    const input = validSubmitFormDeclaration() as Record<string, unknown>;
    delete input.requiresConfirmation;
    const parsed = DeclarationSchema.parse(input);
    expect(parsed.requiresConfirmation).toBe(false);
  });

  it("parses a field without a description (optional)", () => {
    const input = validSubmitFormDeclaration() as any;
    delete input.input.properties.guestName.description;
    const result = DeclarationSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it("rejects an empty field description when present", () => {
    const input = validSubmitFormDeclaration() as any;
    input.input.properties.guestName.description = "";
    const result = DeclarationSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects an unknown fieldType", () => {
    const input = validSubmitFormDeclaration() as any;
    input.input.properties.guestName.fieldType = "checkbox-group";
    const result = DeclarationSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("rejects a declaration with an empty name", () => {
    const input = { ...(validSubmitFormDeclaration() as Record<string, unknown>), name: "" };
    const result = DeclarationSchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it("parses an endpoint declaration with an allowlist", () => {
    const input = {
      name: "sync-ticketing",
      description: "Sync a ticketing event",
      input: {
        type: "object",
        properties: { eventId: { fieldType: "text", label: "Event id" } },
        required: ["eventId"],
      },
      operation: { kind: "endpoint", allowedHosts: ["ticketing-provider.localhost"] },
      requiresConfirmation: true,
    };
    const result = DeclarationSchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it("rejects a discriminated operation missing its kind-specific field", () => {
    const input = {
      name: "broken",
      description: "broken",
      input: { type: "object", properties: {}, required: [] },
      operation: { kind: "submit-form" }, // missing `table`
    };
    const result = DeclarationSchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

describe("InputSchemaSchema", () => {
  it("defaults required to an empty array", () => {
    const parsed = InputSchemaSchema.parse({ type: "object", properties: {} });
    expect(parsed.required).toEqual([]);
  });
});

describe("DeclarationSetSchema", () => {
  it("parses a map of declarations keyed by name", () => {
    const decl = validSubmitFormDeclaration();
    const result = DeclarationSetSchema.safeParse({ reservation: decl });
    expect(result.success).toBe(true);
  });

  it("rejects a set with one malformed declaration", () => {
    const result = DeclarationSetSchema.safeParse({ bad: { name: "bad" } });
    expect(result.success).toBe(false);
  });
});
