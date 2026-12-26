import { describe, expect, it } from "vitest";
import { V1_COMPONENT_CONTRACTS } from "../../src/registry/index.js";
import { CONFORMANCE_CASES } from "./component-conformance.js";

// Remove a key when its case lands; never add one.
const PENDING = [
  "AlbumGrid",
  "ContactSectionConnected",
  "DeclaredForm",
  "HeroCarousel",
  "MediaGallery",
  "MenuDisplay",
  "MenuList",
  "PhotoGallery",
  "SectionDialog",
];

describe("component conformance coverage", () => {
  it("covers every contract that declares an interaction", () => {
    const missing = Object.entries(V1_COMPONENT_CONTRACTS)
      .filter(([, contract]) => (contract.interactions?.length ?? 0) > 0)
      .map(([key]) => key)
      .filter((key) => !(key in CONFORMANCE_CASES) && !PENDING.includes(key));
    expect(missing, `Contracts with declared interactions but no conformance case: ${missing.join(", ")}`).toEqual([]);
  });

  it("does not list a covered key as pending", () => {
    const covered = PENDING.filter((key) => key in CONFORMANCE_CASES);
    expect(covered, `Pending keys that already have a conformance case: ${covered.join(", ")}`).toEqual([]);
  });

  it("only names registry keys in CONFORMANCE_CASES", () => {
    const unknown = Object.keys(CONFORMANCE_CASES).filter((key) => !(key in V1_COMPONENT_CONTRACTS));
    expect(unknown, `Conformance cases for keys absent from the registry: ${unknown.join(", ")}`).toEqual([]);
  });
});
