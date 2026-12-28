/**
 * Tests for v1 concrete component contracts.
 *
 * Verifies all 15 contracts are:
 * - Valid ComponentContract shapes
 * - Registrable without collision
 * - Derived from documented kit source (categories, bindings, behaviors match)
 */
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createRegistry,
  V1_COMPONENT_CONTRACTS,
  ContactSectionContract,
  ContactTabsContract,
  EventGridContract,
  HeroCarouselContract,
  LunchSectionContract,
  MarkdownPageContract,
  MediaGalleryContract,
  MembersGridContract,
  MenuDisplayContract,
  PhotoGalleryContract,
  SiteFooterContract,
  StructuredDataContract,
  ContactSectionConnectedContract,
  ContactTabsAdvancedContract,
  RadarSectionContract,
} from "../../src/registry/index.js";
import type { ComponentContract } from "../../src/registry/index.js";

// ---------------------------------------------------------------------------
// All 15 contracts exist and are registrable
// ---------------------------------------------------------------------------

const CONTRACTS_DIR = fileURLToPath(new URL("../../src/registry/contracts", import.meta.url));

describe("V1 Component Contracts", () => {
  it("every contract file has one map entry and the reverse", () => {
    const contractKeys = readdirSync(CONTRACTS_DIR)
      .filter((file) => file !== "freeze.ts" && file !== "shared-schemas.ts")
      .map((file) =>
        file
          .replace(/\.ts$/, "")
          .split("-")
          .map((part) => part[0].toUpperCase() + part.slice(1))
          .join(""),
      )
      .sort();
    expect(contractKeys).toEqual(Object.keys(V1_COMPONENT_CONTRACTS).sort());
  });

  it("all keys are PascalCase", () => {
    const pascalCaseRegex = /^[A-Z][a-zA-Z0-9]*$/;
    for (const key of Object.keys(V1_COMPONENT_CONTRACTS)) {
      expect(key).toMatch(pascalCaseRegex);
    }
  });

  it("all contracts can be registered without collision", () => {
    const registry = createRegistry(V1_COMPONENT_CONTRACTS);
    expect(registry.size).toBe(Object.keys(V1_COMPONENT_CONTRACTS).length);
  });

  it("registry contract map is frozen after creation", () => {
    const registry = createRegistry(V1_COMPONENT_CONTRACTS);
    expect(Object.isFrozen(registry.contracts)).toBe(true);
    expect(Object.isFrozen(registry)).toBe(true);
  });

  it("contains the 12 shared block names", () => {
    const expectedShared = [
      "ContactSection",
      "ContactTabs",
      "EventGrid",
      "HeroCarousel",
      "LunchSection",
      "MarkdownPage",
      "MediaGallery",
      "MembersGrid",
      "MenuDisplay",
      "PhotoGallery",
      "SiteFooter",
      "StructuredData",
    ];
    for (const name of expectedShared) {
      expect(V1_COMPONENT_CONTRACTS).toHaveProperty(name);
    }
  });

  it("contains the 4 home-page primitive names", () => {
    for (const name of ["TextMedia", "MenuList", "CtaBanner", "FloatingContact"]) {
      expect(V1_COMPONENT_CONTRACTS).toHaveProperty(name);
    }
  });

  it("contains the collection-bound item showcase", () => {
    expect(V1_COMPONENT_CONTRACTS).toHaveProperty("ItemShowcase");
    expect(V1_COMPONENT_CONTRACTS.ItemShowcase?.dataBinding).toBe("collection");
  });

  it("contains the 3 promoted app-local names", () => {
    const expectedPromoted = ["ContactSectionConnected", "ContactTabsAdvanced", "RadarSection"];
    for (const name of expectedPromoted) {
      expect(V1_COMPONENT_CONTRACTS).toHaveProperty(name);
    }
  });
});

// ---------------------------------------------------------------------------
// Category verification (derived from component-contracts-derived.md)
// ---------------------------------------------------------------------------

describe("V1 Contract categories", () => {
  it("ContactSection is connected", () => {
    expect(ContactSectionContract.category).toBe("connected");
  });

  it("ContactTabs is section", () => {
    expect(ContactTabsContract.category).toBe("section");
  });

  it("EventGrid is section", () => {
    expect(EventGridContract.category).toBe("section");
  });

  it("HeroCarousel is section", () => {
    expect(HeroCarouselContract.category).toBe("section");
  });

  it("LunchSection is section", () => {
    expect(LunchSectionContract.category).toBe("section");
  });

  it("MarkdownPage is content", () => {
    expect(MarkdownPageContract.category).toBe("content");
  });

  it("MediaGallery is section", () => {
    expect(MediaGalleryContract.category).toBe("section");
  });

  it("MembersGrid is section", () => {
    expect(MembersGridContract.category).toBe("section");
  });

  it("MenuDisplay is content", () => {
    expect(MenuDisplayContract.category).toBe("content");
  });

  it("PhotoGallery is section", () => {
    expect(PhotoGalleryContract.category).toBe("section");
  });

  it("SiteFooter is layout", () => {
    expect(SiteFooterContract.category).toBe("layout");
  });

  it("StructuredData is meta", () => {
    expect(StructuredDataContract.category).toBe("meta");
  });

  it("ContactSectionConnected is connected", () => {
    expect(ContactSectionConnectedContract.category).toBe("connected");
  });

  it("ContactTabsAdvanced is section", () => {
    expect(ContactTabsAdvancedContract.category).toBe("section");
  });

  it("RadarSection is section", () => {
    expect(RadarSectionContract.category).toBe("section");
  });
});

// ---------------------------------------------------------------------------
// Data binding verification
// ---------------------------------------------------------------------------

describe("V1 Contract data bindings", () => {
  const noBindingComponents: [string, ComponentContract][] = [
    ["ContactSection", ContactSectionContract],
    ["ContactTabs", ContactTabsContract],
    ["HeroCarousel", HeroCarouselContract],
    ["LunchSection", LunchSectionContract],
    ["MediaGallery", MediaGalleryContract],
    ["MembersGrid", MembersGridContract],
    ["MenuDisplay", MenuDisplayContract],
    ["SiteFooter", SiteFooterContract],
    ["StructuredData", StructuredDataContract],
    ["ContactSectionConnected", ContactSectionConnectedContract],
    ["ContactTabsAdvanced", ContactTabsAdvancedContract],
  ];

  for (const [name, contract] of noBindingComponents) {
    it(`${name} has no data binding`, () => {
      expect(contract.dataBinding).toBe("none");
    });
  }

  it("EventGrid supports collection binding", () => {
    expect(EventGridContract.dataBinding).toBe("collection");
  });

  it("PhotoGallery supports collection binding", () => {
    expect(PhotoGalleryContract.dataBinding).toBe("collection");
  });

  it("MarkdownPage supports content binding", () => {
    expect(MarkdownPageContract.dataBinding).toBe("content");
  });

  it("RadarSection supports collection binding", () => {
    expect(RadarSectionContract.dataBinding).toBe("collection");
  });
});

// ---------------------------------------------------------------------------
// Declared behaviors verification
// ---------------------------------------------------------------------------

describe("V1 Contract declared behaviors", () => {
  const noBehaviorComponents: [string, ComponentContract][] = [
    ["ContactSection", ContactSectionContract],
    ["ContactTabs", ContactTabsContract],
    ["EventGrid", EventGridContract],
    ["HeroCarousel", HeroCarouselContract],
    ["LunchSection", LunchSectionContract],
    ["MarkdownPage", MarkdownPageContract],
    ["MediaGallery", MediaGalleryContract],
    ["MembersGrid", MembersGridContract],
    ["MenuDisplay", MenuDisplayContract],
    ["PhotoGallery", PhotoGalleryContract],
    ["SiteFooter", SiteFooterContract],
    ["StructuredData", StructuredDataContract],
  ];

  for (const [name, contract] of noBehaviorComponents) {
    it(`${name} declares no behaviors`, () => {
      expect(contract.declaredBehaviors).toEqual([]);
    });
  }

  it("ContactSectionConnected declares toast behavior", () => {
    expect(ContactSectionConnectedContract.declaredBehaviors).toContain("toast");
  });

  it("ContactTabsAdvanced declares tab-sync behavior", () => {
    expect(ContactTabsAdvancedContract.declaredBehaviors).toContain("tab-sync");
  });

  it("RadarSection declares route-navigate behavior", () => {
    expect(RadarSectionContract.declaredBehaviors).toContain("route-navigate");
  });
});

// ---------------------------------------------------------------------------
// Slot verification
// ---------------------------------------------------------------------------

describe("V1 Contract slots", () => {
  it("SiteFooter targets footer slot", () => {
    expect(SiteFooterContract.slots).toContain("footer");
  });

  it("StructuredData targets header slot", () => {
    expect(StructuredDataContract.slots).toContain("header");
  });

  it("most section components target main slot", () => {
    const mainSlotComponents = [
      ContactSectionContract,
      ContactTabsContract,
      EventGridContract,
      HeroCarouselContract,
      LunchSectionContract,
      MarkdownPageContract,
      MediaGalleryContract,
      MembersGridContract,
      MenuDisplayContract,
      PhotoGalleryContract,
    ];
    for (const contract of mainSlotComponents) {
      expect(contract.slots).toContain("main");
    }
  });
});

// ---------------------------------------------------------------------------
// Config schema validation
// ---------------------------------------------------------------------------

describe("V1 Contract config schemas are functional Zod schemas", () => {
  it("all 15 contracts have a configSchema with safeParse", () => {
    for (const contract of Object.values(V1_COMPONENT_CONTRACTS)) {
      expect(typeof contract.configSchema.safeParse).toBe("function");
    }
  });

  it("HeroCarousel configSchema accepts valid props", () => {
    const result = HeroCarouselContract.configSchema.safeParse({
      slides: [{ desktopImage: "/hero.jpg", alt: "Hero" }],
      autoplay: true,
      interval: 5000,
    });
    expect(result.success).toBe(true);
  });

  it("HeroCarousel configSchema rejects invalid slide shape", () => {
    const result = HeroCarouselContract.configSchema.safeParse({
      slides: [{ invalid: true }], // missing desktopImage and alt
    });
    expect(result.success).toBe(false);
  });

  it("EventGrid configSchema accepts valid props", () => {
    const result = EventGridContract.configSchema.safeParse({
      heading: "Events",
      theme: "dark",
      items: [{ id: "1", title: "Event", date: "2026-01-01" }],
    });
    expect(result.success).toBe(true);
  });

  it("SiteFooter configSchema accepts valid props", () => {
    const result = SiteFooterContract.configSchema.safeParse({
      brandName: "My Site",
      quickLinks: [{ label: "Home", href: "/" }],
      social: [{ platform: "instagram", url: "https://instagram.com/test" }],
    });
    expect(result.success).toBe(true);
  });

  it("empty object is valid for all contracts (all fields optional)", () => {
    for (const [key, contract] of Object.entries(V1_COMPONENT_CONTRACTS)) {
      const result = contract.configSchema.safeParse({});
      expect(result.success, `${key} should accept empty object`).toBe(true);
    }
  });
});
