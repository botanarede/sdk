// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CtaBanner,
  EventGrid,
  FaqAccordion,
  FloatingContact,
  ItemShowcase,
  PhotoGallery,
  SiteFooter,
  TextMedia,
} from "../../src/react/components/index.js";
import { SiteHeader } from "../../src/react/render/site-chrome.js";
import type { CmsComponentProps } from "../../src/react/components/helpers.js";

afterEach(cleanup);

const IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64'%3E%3Crect width='64' height='64' fill='%23557799'/%3E%3C/svg%3E";

function props(overrides: Record<string, unknown> = {}): CmsComponentProps {
  return { sectionId: "s", dispatch: vi.fn(), ...overrides } as CmsComponentProps;
}

const fieldMap = {
  title: "name",
  description: "about",
  value: "amount",
  group: "kind",
  image: "picture",
  subtitle: "note",
};

const showcaseItems = [
  {
    name: "One",
    about: "First details",
    amount: 1200,
    kind: "First",
    picture: IMAGE,
    note: "A",
    ignored: "not-mapped-value",
  },
  { name: "Two", about: "Second details", amount: 980, kind: "Second", picture: IMAGE, note: "B" },
  { name: "Three", about: "Third details", amount: 640, kind: "Second", note: "C" },
];

describe("ItemShowcase", () => {
  it("derives and reorders tabs from the mapped group, ignores unmapped columns, and formats values", () => {
    const { container } = render(
      createElement(
        ItemShowcase,
        props({
          heading: "Showcase",
          fieldMap,
          items: showcaseItems,
          groupOrder: ["Second", "First", "Missing", "Second"],
          valueFormat: { kind: "currency", locale: "en-US", currency: "USD" },
        }),
      ),
    );
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Second", "First"]);
    const panel = container.querySelector('[role="tabpanel"]')!;
    expect(panel.textContent).toContain("Two");
    expect(panel.textContent).toContain("Three");
    expect(panel.textContent).not.toContain("One");
    expect(panel.textContent).not.toContain("not-mapped-value");
    expect(panel.textContent).toContain("$980.00");
    expect(screen.getByRole("button", { name: "Next image" })).toBeTruthy();
  });

  it("has no tabs without a group mapping and uses the shared number and text formats", () => {
    const { container } = render(
      createElement(
        ItemShowcase,
        props({
          heading: "Showcase",
          fieldMap: { title: "name", description: "about", value: "amount" },
          items: showcaseItems,
          valueFormat: { kind: "number", locale: "en-US" },
        }),
      ),
    );
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.textContent).toContain("1,200");
    expect(container.textContent).toContain("One");
    cleanup();
    const text = render(
      createElement(
        ItemShowcase,
        props({
          fieldMap: { title: "name", value: "amount" },
          items: [{ name: "One", amount: 1200 }],
          valueFormat: { kind: "text" },
        }),
      ),
    );
    expect(text.container.textContent).toContain("1200");
  });

  it("shows only rows with images in the carousel and opens a labelled details region", async () => {
    const { container } = render(
      createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items: showcaseItems })),
    );
    const carousel = container.querySelector('[aria-roledescription="carousel"]')!;
    expect(carousel.getAttribute("aria-label")).toBe("Showcase images");
    expect(container.querySelector('[aria-roledescription="slide"]')!.getAttribute("aria-label")).toBe("Slide 1 of 2");
    const next = screen.getByRole("button", { name: "Next image" });
    next.click();
    await Promise.resolve();
    expect(container.querySelector('[aria-roledescription="slide"]')!.getAttribute("aria-label")).toBe("Slide 2 of 2");
    const details = screen.getByRole("button", { name: "Details: One" });
    expect(details.getAttribute("aria-expanded")).toBe("false");
    details.click();
    await Promise.resolve();
    const panel = document.getElementById(details.getAttribute("aria-controls")!)!;
    expect(panel.getAttribute("role")).toBe("region");
    expect(panel.hidden).toBe(false);
    expect(panel.textContent).toContain("First details");
  });

  it("shows emptyMessage for an empty binding and no carousel for carousel none", () => {
    const { container } = render(
      createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items: [], emptyMessage: "Empty now" })),
    );
    expect(container.textContent).toContain("Empty now");
    cleanup();
    const noCarousel = render(
      createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items: showcaseItems, carousel: "none" })),
    );
    expect(noCarousel.container.querySelector('[aria-roledescription="carousel"]')).toBeNull();
  });

  it("cardSurface scopes the list card to a theme surface and is absent by default", () => {
    const { container } = render(
      createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items: showcaseItems, cardSurface: "light" })),
    );
    expect(container.querySelector("[data-showcase-list]")!.getAttribute("data-cms-surface")).toBe("light");
    cleanup();
    const plain = render(createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items: showcaseItems })));
    expect(plain.container.querySelector("[data-showcase-list]")!.hasAttribute("data-cms-surface")).toBe(false);
  });

  it("keeps an open details row keyed to its row id across reordering", async () => {
    const items = [
      { id: "first", name: "One", about: "First details" },
      { id: "second", name: "Two", about: "Second details" },
    ];
    const { rerender } = render(createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items })));
    const details = screen.getByRole("button", { name: "Details: One" });
    details.click();
    await Promise.resolve();
    expect(details.getAttribute("aria-expanded")).toBe("true");
    rerender(createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items: [...items].reverse() })));
    await Promise.resolve();
    expect(screen.getByRole("button", { name: "Details: One" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Details: Two" }).getAttribute("aria-expanded")).toBe("false");
  });
});

describe("layout options", () => {
  const gallery = [
    { src: IMAGE, alt: "One" },
    { src: IMAGE, alt: "Two" },
  ];

  it.each([
    ["none", "0px"],
    ["sm", "0.25rem"],
    ["md", "0.5rem"],
  ])("PhotoGallery gap %s sets the grid gap", (gap, expected) => {
    const { container } = render(
      createElement(PhotoGallery, props({ sections: [{ title: "Gallery", images: gallery }], gap })),
    );
    expect((container.querySelector("section > div > div") as HTMLElement).style.gap).toBe(expected);
  });

  it("PhotoGallery explicit columns stack to one column on a phone", () => {
    const { container } = render(
      createElement(PhotoGallery, props({ sections: [{ images: gallery }], columns: 3, gap: "sm" })),
    );
    expect(container.querySelector("[data-photo-gallery-columns='1']")).toBeTruthy();
    expect(container.querySelector("style[data-photo-gallery-style]")!.textContent).toContain("max-width:640px");
    cleanup();
    const legacy = render(createElement(PhotoGallery, props({ sections: [{ images: gallery }], columns: 4 })));
    expect(legacy.container.querySelector("[data-photo-gallery-columns]")).toBeNull();
    expect(legacy.container.querySelector("style[data-photo-gallery-style]")).toBeNull();
  });

  it("PhotoGallery rounded false and each aspect change only the thumbnails", () => {
    const { container } = render(
      createElement(
        PhotoGallery,
        props({ sections: [{ title: "Gallery", images: gallery }], rounded: false, aspect: "landscape" }),
      ),
    );
    const image = container.querySelector("img")!;
    expect(image.style.borderRadius).toBe("0px");
    expect(image.style.aspectRatio).toBe("4 / 3");
  });

  it("EventGrid stacked puts the time on its own line and keeps locale/time zone in config", () => {
    const { container } = render(
      createElement(
        EventGrid,
        props({
          heading: "Events",
          locale: "en-US",
          timeZone: "UTC",
          ticketLabel: "Tickets",
          ticketEvent: "ticket",
          metaLayout: "stacked",
          items: [
            {
              id: "e",
              title: "Event",
              date: "2027-05-01",
              time: "20:00",
              location: "Room",
              link: "https://example.test/event",
            },
          ],
        }),
      ),
    );
    const paragraphs = [...container.querySelectorAll("article p")].map((node) => node.textContent);
    expect(paragraphs.some((text) => text?.includes("•"))).toBe(false);
    expect(paragraphs.some((text) => text === "20:00")).toBe(true);
    expect(paragraphs.some((text) => text === "Room")).toBe(true);
  });

  it("EventGrid cardSize and imageAspect are opt-in layout options", () => {
    const item = {
      id: "e",
      title: "Event",
      date: "2027-05-01",
      image: IMAGE,
      flyer: IMAGE,
      link: "https://example.test/event",
    };
    const { container } = render(
      createElement(EventGrid, props({ heading: "Events", items: [item], cardSize: "wide", imageAspect: "tall" })),
    );
    const grid = container.querySelector("article")!.parentElement as HTMLElement;
    expect(grid.style.gridTemplateColumns).toContain("auto-fit");
    const image = container.querySelector("article img") as HTMLImageElement;
    expect(image.style.aspectRatio).toBe("2 / 3");
    expect(image.style.height).toBe("auto");
    cleanup();
    const plain = render(createElement(EventGrid, props({ heading: "Events", items: [item] })));
    const plainGrid = plain.container.querySelector("article")!.parentElement as HTMLElement;
    expect(plainGrid.style.gridTemplateColumns).toContain("auto-fill");
    const plainImage = plain.container.querySelector("article img") as HTMLImageElement;
    expect(plainImage.style.height).toBe("12rem");
    expect(plainImage.style.aspectRatio).toBe("");
  });

  it("TextMedia applies text:media ratios and aligns the columns", () => {
    const { container } = render(
      createElement(
        TextMedia,
        props({
          heading: "Title",
          paragraphs: ["Body"],
          image: { src: IMAGE, alt: "Synthetic" },
          columns: "3:2",
          align: "start",
        }),
      ),
    );
    const grid = container.querySelector("section > div") as HTMLElement;
    expect(grid.style.gridTemplateColumns).toContain("3fr");
    expect(grid.style.gridTemplateColumns).toContain("2fr");
    expect(grid.style.alignItems).toBe("start");
    expect(grid.getAttribute("data-text-media-columns")).toBe("true");
    expect(container.querySelector("style[data-text-media-columns]")!.textContent).toContain("max-width:768px");
    expect(container.querySelector("[data-media-side]")).toBeNull();
    cleanup();
    const start = render(
      createElement(
        TextMedia,
        props({
          heading: "Title",
          paragraphs: ["Body"],
          image: { src: IMAGE, alt: "Synthetic" },
          imagePosition: "right",
          mediaSide: "start",
        }),
      ),
    );
    const startGrid = start.container.querySelector("section > div") as HTMLElement;
    expect(startGrid.getAttribute("data-media-side")).toBe("start");
    expect(startGrid.getAttribute("data-image-position")).toBe("left");
    expect(startGrid.firstElementChild!.tagName).toBe("IMG");
    cleanup();
    const end = render(
      createElement(
        TextMedia,
        props({
          heading: "Title",
          paragraphs: ["Body"],
          image: { src: IMAGE, alt: "Synthetic" },
          imagePosition: "left",
          mediaSide: "end",
        }),
      ),
    );
    const endGrid = end.container.querySelector("section > div") as HTMLElement;
    expect(endGrid.getAttribute("data-image-position")).toBe("right");
    expect(endGrid.firstElementChild!.tagName).not.toBe("IMG");
  });

  it("CtaBanner strip renders a text surface, image band and trailing button", () => {
    const { container } = render(
      createElement(
        CtaBanner,
        props({
          title: "Title",
          lines: ["Line"],
          image: { src: IMAGE, alt: "Synthetic" },
          ctaLabel: "Go",
          ctaHref: "/go",
          layout: "strip",
        }),
      ),
    );
    const section = container.querySelector("section")!;
    expect(section.textContent).toContain("Title");
    expect(section.textContent).toContain("Line");
    expect(section.querySelector("img")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go" })).toBeTruthy();
    expect((section.firstElementChild as HTMLElement).style.gridTemplateColumns).toContain("repeat(auto-fit");
  });

  it("FloatingContact keeps its default accent and supports lg plus a theme surface", () => {
    const { container } = render(createElement(FloatingContact, props({ href: "/contact", label: "Contact" })));
    const link = screen.getByRole("link", { name: "Contact" });
    expect(link.style.width).toBe("3.5rem");
    expect(link.hasAttribute("data-cms-surface")).toBe(false);
    cleanup();
    render(
      createElement(FloatingContact, props({ href: "/contact", label: "Contact", size: "lg", surface: "primary" })),
    );
    const large = screen.getByRole("link", { name: "Contact" });
    expect(large.style.width).toBe("4.5rem");
    expect(large.getAttribute("data-cms-surface")).toBe("primary");
    expect(large.style.backgroundColor).toBe("var(--cms-color-bg)");
    expect(container).toBeTruthy();
  });

  it("FaqAccordion defaultOpen controls the initial disclosure state, and the default stays closed", () => {
    const items = [
      { question: "Q1", answer: "A1" },
      { question: "Q2", answer: "A2" },
    ];
    const all = render(createElement(FaqAccordion, props({ items, defaultOpen: "all" })));
    expect(all.container.querySelector("section")!.getAttribute("data-default-open")).toBe("all");
    for (const button of all.container.querySelectorAll("button"))
      expect(button.getAttribute("aria-expanded")).toBe("true");
    cleanup();
    const none = render(createElement(FaqAccordion, props({ items, defaultOpen: "none" })));
    for (const button of none.container.querySelectorAll("button"))
      expect(button.getAttribute("aria-expanded")).toBe("false");
    cleanup();
    const omitted = render(createElement(FaqAccordion, props({ items })));
    for (const button of omitted.container.querySelectorAll("button"))
      expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("FaqAccordion cards uses bordered surface cards and the heading font, and its default has no variant", () => {
    const { container } = render(
      createElement(FaqAccordion, props({ heading: "FAQ", variant: "cards", items: [{ question: "Q", answer: "A" }] })),
    );
    expect(container.querySelector("section")!.getAttribute("data-variant")).toBe("cards");
    const card = container.querySelector("section > div") as HTMLElement;
    expect(card.getAttribute("style")).toContain("border: 1px solid var(--cms-color-border)");
    expect((container.querySelector("h3") as HTMLElement).style.fontFamily).toBe("var(--cms-font-heading)");
  });

  it("SiteFooter hidden location renders nothing and the card belongs only to three", () => {
    const hidden = render(
      createElement(SiteFooter, props({ brandName: "Brand", location: { address: "Secret", hidden: true } })),
    );
    expect(hidden.container.querySelector("[data-footer-location]")).toBeNull();
    cleanup();
    const address = render(
      createElement(
        SiteFooter,
        props({ brandName: "Brand", location: { heading: "Visit", address: "100 Example Avenue" } }),
      ),
    );
    const card = address.container.querySelector("[data-footer-location]")!;
    expect(card.textContent).toContain("100 Example Avenue");
    expect(card.getAttribute("style")).toBeNull();
    expect(card.querySelector("svg")).toBeNull();
    expect(card.querySelector("img")).toBeNull();
    cleanup();
    const three = render(
      createElement(
        SiteFooter,
        props({
          layout: "three",
          brandName: "Brand",
          hours: [{ day: "Monday", value: "Closed" }],
          quickLinks: [{ label: "Docs", href: "/docs" }],
          social: [{ platform: "Example", url: "https://example.test/social", icon: "youtube" }],
          location: { address: "100 Example Avenue" },
          about: ["Synthetic about"],
        }),
      ),
    );
    expect(three.container.querySelector("footer")!.getAttribute("data-footer-layout")).toBe("three");
    expect(three.container.querySelector("[data-footer-location]")!.getAttribute("style")).toContain("border:");
    expect(three.container.querySelector("[data-footer-location] svg")).toBeTruthy();
    expect(three.container.querySelector("[data-footer-about]")!.textContent).toContain("Synthetic about");
    expect(three.container.querySelector('[aria-label="Example"] svg')).toBeTruthy();
  });

  it("Header menuButton icon keeps the accessible name and replaces the text with an icon", () => {
    const { container } = render(
      createElement(SiteHeader, {
        title: "Site",
        nav: [],
        menuLinks: [],
        menuLabel: "Open menu",
        closeLabel: "Close",
        layout: { menuButton: "icon" },
      }),
    );
    const button = container.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("Open menu");
    expect(button.textContent).toBe("");
    expect(button.querySelector("svg")).toBeTruthy();
  });
});
