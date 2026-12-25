// @vitest-environment jsdom
/**
 * Components added or extended while comparing the pilot
 * tenant with its legacy baseline. Synthetic data.
 */
import { afterEach, describe, expect, it } from "vitest";
import { createElement, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { EventGrid, HeroCarousel, SectionDialog, SiteFooter } from "../../src/react/components/index.js";
import { eventJsonLd } from "../../src/react/components/event-grid.js";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const base = { sectionId: "s1", dispatch: async () => ({ ok: true }) as never };
const renderSections = (sections: unknown): ReactNode =>
  createElement(
    "div",
    { "data-nested": true },
    (sections as { id: string }[]).map((s) => createElement("p", { key: s.id }, s.id)),
  );

describe("SectionDialog", () => {
  it("the trigger opens the nested sections in a modal panel; Escape closes it", () => {
    render(
      createElement(SectionDialog, {
        ...base,
        triggerLabel: "Book",
        title: "Booking",
        sections: [{ id: "booking-form" }],
        renderSections,
      }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByText("Book"));
    const dialog = screen.getByRole("dialog", { name: "Booking" });
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(screen.getByText("booking-form")).toBeTruthy();
    // Escape is native to <dialog> (cancel, then close); jsdom does not implement it, so dispatch what the browser fires.
    act(() => {
      dialog.dispatchEvent(new Event("cancel"));
      dialog.dispatchEvent(new Event("close"));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens from its URL hash, on load and on hash change, and anchors that hash", () => {
    window.history.replaceState(null, "", "/#booking");
    const { container } = render(
      createElement(SectionDialog, { ...base, triggerLabel: "Book", hash: "booking", sections: [], renderSections }),
    );
    expect(container.querySelector("#booking")).not.toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Close"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.hash).toBe("");
    act(() => {
      window.location.hash = "booking";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("EventGrid structured data", () => {
  const items = [
    {
      id: "e1",
      title: "Synthetic Night",
      date: "2026-10-01T03:00:00.000Z",
      time: "19:00",
      image: "https://cdn.example/e1.jpg",
      link: "https://tickets.example/e1",
    },
  ];

  it("one schema.org event per item, starting at the local day and time", () => {
    const [event] = eventJsonLd(
      items,
      { type: "MusicEvent", performerType: "MusicGroup", currency: "BRL", url: "https://venue.example/agenda" },
      "America/Sao_Paulo",
    );
    expect(event).toMatchObject({
      "@type": "MusicEvent",
      name: "Synthetic Night",
      startDate: "2026-10-01T19:00:00-03:00",
      image: "https://cdn.example/e1.jpg",
      url: "https://venue.example/agenda",
      performer: { "@type": "MusicGroup", name: "Synthetic Night" },
      offers: { url: "https://tickets.example/e1", priceCurrency: "BRL" },
    });
  });

  it("starts a date-only item on that calendar day in the venue zone", () => {
    const [event] = eventJsonLd(
      [{ id: "e2", title: "Day only", date: "2026-10-03", time: "20:00" }],
      { type: "Event" },
      "America/Sao_Paulo",
    );
    expect(event).toMatchObject({ startDate: "2026-10-03T20:00:00-03:00" });
  });

  it("keeps startDate a valid day for a date-only value that rolls over (2026-02-31 is 2026-03-03)", () => {
    const [event] = eventJsonLd([{ id: "e3", title: "Rolled", date: "2026-02-31" }], { type: "Event" }, "UTC");
    expect(event).toMatchObject({ startDate: "2026-03-03T00:00:00+00:00" });
  });

  it("is rendered as JSON-LD with the cards, and a see-all link sits next to the heading", () => {
    const { container } = render(
      createElement(EventGrid, {
        ...base,
        items,
        heading: "Next",
        moreLink: { label: "See all", href: "/agenda" },
        timeZone: "America/Sao_Paulo",
        structuredData: { type: "MusicEvent" },
      }),
    );
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(JSON.parse(script?.textContent ?? "[]")[0].name).toBe("Synthetic Night");
    expect(screen.getByText("See all").getAttribute("href")).toBe("/agenda");
  });
});

describe("SiteFooter location and restricted link", () => {
  it("renders the map link, address, localized headings and the restricted-area link", () => {
    render(
      createElement(SiteFooter, {
        ...base,
        brandName: "Synthetic Venue",
        quickLinks: [{ label: "Agenda", href: "/agenda" }],
        linksHeading: "Quick links",
        rightsText: "Rights reserved.",
        location: {
          heading: "Where",
          address: "1 Synthetic Street",
          mapImage: "/map.webp",
          mapLink: "https://maps.example/?q=venue",
          mapLinkLabel: "Open map",
        },
        restrictedLink: { label: "Staff", href: "https://admin.example/" },
      }),
    );
    expect(screen.getByText("Quick links")).toBeTruthy();
    expect(screen.getByText("Open map").getAttribute("href")).toBe("https://maps.example/?q=venue");
    expect(screen.getByText("1 Synthetic Street")).toBeTruthy();
    expect(screen.getByText("Staff").getAttribute("href")).toBe("https://admin.example/");
    expect(screen.getByText(/Rights reserved\./)).toBeTruthy();
  });
});

describe("HeroCarousel actions", () => {
  it("renders every call-to-action; external ones open a new tab", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    });
    render(
      createElement(HeroCarousel, {
        ...base,
        autoplay: false,
        slides: [{ desktopImage: "/wide.svg", alt: "Slide" }],
        overlay: {
          title: "Venue",
          actions: [
            { label: "Corporate", href: "/contact#corporate" },
            { label: "Directions", href: "https://maps.example/" },
          ],
        },
      }),
    );
    expect(screen.getByText("Corporate").getAttribute("target")).toBeNull();
    expect(screen.getByText("Directions").getAttribute("target")).toBe("_blank");
  });
});
