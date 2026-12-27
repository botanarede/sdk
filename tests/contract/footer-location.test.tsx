// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SiteFooter } from "../../src/react/components/site-footer";

afterEach(cleanup);

const MAP_IMAGE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";

// Captured from the original component with no layout and with only the pre-existing location
// props. The default and columns paths keep this markup; the three layout opts into the card.
const DEFAULT_LOCATION_HTML = `<div data-footer-location="true"><h3 style="font-weight: 600; margin-bottom: 0.75rem; font-size: 0.875rem;">Location</h3><a href="https://example.com/map" target="_blank" rel="noopener noreferrer" style="color: var(--cms-color-accent); text-decoration: none; font-size: 0.875rem; display: inline-block; margin-top: 0.5rem;">View map</a><p style="color: var(--cms-color-text-muted); font-size: 0.875rem; margin-top: 0.5rem;">100 Example Avenue</p></div>`;
const DEFAULT_LOCATION_WITH_MAP_HTML = `<div data-footer-location="true"><h3 style="font-weight: 600; margin-bottom: 0.75rem; font-size: 0.875rem;">Location</h3><a href="https://example.com/map" target="_blank" rel="noopener noreferrer"><img alt="Synthetic map" width="471" height="196" loading="lazy" decoding="async" style="width: 100%; height: auto; border-radius: 0.375rem;" src="${MAP_IMAGE}"></a><a href="https://example.com/map" target="_blank" rel="noopener noreferrer" style="color: var(--cms-color-accent); text-decoration: none; font-size: 0.875rem; display: inline-block; margin-top: 0.5rem;">View map</a><p style="color: var(--cms-color-text-muted); font-size: 0.875rem; margin-top: 0.5rem;">100 Example Avenue</p></div>`;

const baseProps = {
  sectionId: "site-footer",
  componentType: "SiteFooter",
  dispatch: async () => ({ ok: true }) as never,
  brandName: "Hello, world",
  tagline: "A synthetic place",
  linksHeading: "Links",
  quickLinks: [{ label: "Menu", href: "/menu" }],
  socialHeading: "Follow",
  social: [{ platform: "Instagram", url: "https://example.com/social", icon: "instagram" }],
  hoursHeading: "Hours",
  hours: [{ day: "Friday", value: "18:00–01:00" }],
  copyrightYear: 2026,
  rightsText: "All rights reserved.",
};

const location = {
  heading: "Location",
  address: "100 Example Avenue",
  mapLink: "https://example.com/map",
  mapLinkLabel: "View map",
};

function footerHtml(layout?: string, mapImage?: string, extraLocation: Record<string, unknown> = {}): string {
  const { container } = render(
    createElement(SiteFooter, {
      ...baseProps,
      ...(layout ? { layout } : {}),
      location: { ...location, ...(mapImage ? { mapImage } : {}), ...extraLocation },
    }),
  );
  return container.innerHTML;
}

function locationHtml(layout?: string, mapImage?: string, extraLocation: Record<string, unknown> = {}): string {
  const { container } = render(
    createElement(SiteFooter, {
      ...baseProps,
      ...(layout ? { layout } : {}),
      location: { ...location, ...(mapImage ? { mapImage } : {}), ...extraLocation },
    }),
  );
  return container.querySelector("[data-footer-location]")?.outerHTML ?? "";
}

describe("SiteFooter location", () => {
  it("keeps the absent and columns paths byte-identical to the original location markup", () => {
    expect(locationHtml()).toBe(DEFAULT_LOCATION_HTML);
    cleanup();
    expect(locationHtml("columns")).toBe(DEFAULT_LOCATION_HTML);
  });

  it("ignores the new card and map-link treatment with mapImage in the absent and columns paths", () => {
    expect(locationHtml(undefined, MAP_IMAGE, { mapAlt: "Synthetic map" })).toBe(DEFAULT_LOCATION_WITH_MAP_HTML);
    cleanup();
    expect(locationHtml("columns", MAP_IMAGE, { mapAlt: "Synthetic map" })).toBe(DEFAULT_LOCATION_WITH_MAP_HTML);
  });

  it("explicit columns equals the whole absent-layout footer", () => {
    const absent = footerHtml(undefined, MAP_IMAGE, { mapAlt: "Synthetic map" });
    cleanup();
    const columns = footerHtml("columns", MAP_IMAGE, { mapAlt: "Synthetic map" });
    expect(columns).toBe(absent);
    const { container } = render(createElement(SiteFooter, { ...baseProps, layout: "columns", location }));
    expect(container.querySelector("footer")!.hasAttribute("data-footer-layout")).toBe(false);
  });

  it("the three layout shows the footer logo in the brand column", () => {
    const { container } = render(
      createElement(SiteFooter, {
        ...baseProps,
        location,
        layout: "three",
        logo: { url: MAP_IMAGE, alt: "Synthetic logo" },
      }),
    );
    const brand = container.querySelector("[data-footer-brand]")!;
    expect(brand.querySelector("img")!.getAttribute("alt")).toBe("Synthetic logo");
    expect(brand.textContent).toContain("Hello, world");
    expect(container.querySelector("footer")!.getAttribute("data-footer-layout")).toBe("three");
  });

  it("three uses the card treatment and mapAlt for the image and map-link accessible name", () => {
    const { container } = render(
      createElement(SiteFooter, {
        ...baseProps,
        layout: "three",
        location: { ...location, mapImage: MAP_IMAGE, mapAlt: "Synthetic map" },
      }),
    );
    const card = container.querySelector("[data-footer-location]") as HTMLElement;
    const image = card.querySelector("img")!;
    expect(card.style.border).toBe("1px solid var(--cms-color-border)");
    expect(card.querySelector("svg")).not.toBeNull();
    expect(image.getAttribute("src")).toContain("data:image/gif;base64");
    expect(image.getAttribute("alt")).toBe("Synthetic map");
    expect(image.closest("a")!.getAttribute("aria-label")).toBe("Synthetic map");
    expect(image.style.display).toBe("block");
  });

  it("three keeps an empty map alt when mapAlt is omitted", () => {
    const { container } = render(
      createElement(SiteFooter, {
        ...baseProps,
        layout: "three",
        location: { ...location, mapImage: MAP_IMAGE },
      }),
    );
    expect(container.querySelector("[data-footer-location] img")!.getAttribute("alt")).toBe("");
  });

  it("three hides the whole location card when hidden is set", () => {
    const { container } = render(
      createElement(SiteFooter, {
        ...baseProps,
        layout: "three",
        location: { ...location, mapImage: MAP_IMAGE, mapAlt: "Synthetic map", hidden: true },
      }),
    );
    expect(container.querySelector("[data-footer-location]")).toBeNull();
  });
});
