import { describe, expect, it } from "vitest";
import {
  CAPABILITY_ID_PATTERN,
  CapabilityCatalogueSchema,
  STUDIO_CAPABILITIES,
  type CapabilityEntry,
} from "../../src/connectors/index.js";

describe("capability catalogue naming", () => {
  it("accepts the studio catalogue: unique ids that match the pattern, each with an effect", () => {
    expect(CapabilityCatalogueSchema.safeParse(STUDIO_CAPABILITIES).success).toBe(true);
    for (const entry of STUDIO_CAPABILITIES) expect(entry.id).toMatch(CAPABILITY_ID_PATTERN);
  });

  it("lists exactly the decided studio ids with their effects", () => {
    expect(STUDIO_CAPABILITIES.map((entry) => [entry.id, entry.effect])).toEqual([
      ["studio.sessions.list", "read"],
      ["studio.plans.list", "read"],
      ["studio.members.search", "read"],
      ["studio.contracts.list", "read"],
      ["studio.leads.create", "write"],
      ["studio.trialBookings.create", "write"],
    ]);
    const ids = STUDIO_CAPABILITIES.map((entry) => entry.id);
    expect(ids).not.toContain("studio.bookings.create");
    expect(ids).not.toContain("studio.bookings.cancel");
  });

  it.each([
    "studio.sessions",
    "studio.sessions.list.extra",
    "Studio.sessions.list",
    "studio.Sessions.list",
    "studio.sessions.",
    "studio..list",
    "studio.sessions.list-all",
    "studio.sessions.list_all",
    "1studio.sessions.list",
    "",
  ])("refuses the id %j", (id) => {
    expect(CapabilityCatalogueSchema.safeParse([{ id, effect: "read" }]).success).toBe(false);
  });

  it("refuses a duplicate id, even with another effect", () => {
    const entries: CapabilityEntry[] = [
      { id: "studio.sessions.list", effect: "read" },
      { id: "studio.sessions.list", effect: "write" },
    ];
    const result = CapabilityCatalogueSchema.safeParse(entries);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Duplicate capability id");
  });

  it("refuses an unknown effect and an extra key", () => {
    expect(CapabilityCatalogueSchema.safeParse([{ id: "studio.sessions.list", effect: "delete" }]).success).toBe(false);
    expect(
      CapabilityCatalogueSchema.safeParse([{ id: "studio.sessions.list", effect: "read", note: "x" }]).success,
    ).toBe(false);
  });
});
