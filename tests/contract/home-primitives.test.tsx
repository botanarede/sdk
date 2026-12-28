// @vitest-environment jsdom
/**
 * The home-page primitives: TextMedia, MenuList, CtaBanner, FloatingContact and the additive optional props of
 * HeroCarousel, PhotoGallery, EventGrid and SiteFooter. Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import { createElement } from "react";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import type { ReactNode } from "react";
import * as Components from "../../src/react/components/index.js";
import {
  CtaBanner,
  EventGrid,
  FloatingContact,
  HeroCarousel,
  MenuList,
  PhotoGallery,
  SiteFooter,
  TextMedia,
} from "../../src/react/components/index.js";
import type { CmsComponentProps } from "../../src/react/components/index.js";
import {
  V1_COMPONENT_CONTRACTS,
  createRegistry,
  extendRegistry,
  RegistryCollisionError,
  validate,
  resolve,
  TextMediaContract,
  MenuListContract,
  CtaBannerContract,
  FloatingContactContract,
  EventGridContract,
  HeroCarouselContract,
  ItemShowcaseContract,
  PhotoGalleryContract,
  SiteFooterContract,
} from "../../src/core/index.js";
import { CmsProvider, PlanRenderer } from "../../src/react/index.js";
import type { ComponentMap } from "../../src/react/index.js";

type Composition = {
  pages: { sections: { id: string; type: string; props: Record<string, unknown> }[] }[];
};
const composition = JSON.parse(
  readFileSync(join(__dirname, "..", "fixtures", "home-composition.json"), "utf8"),
) as Composition;

beforeEach(() => {
  // jsdom has no matchMedia; the hero carousel reads the reduced-motion preference after mount.
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

afterEach(() => cleanup());

function props(overrides: Record<string, unknown> = {}): CmsComponentProps {
  return { sectionId: "s", dispatch: vi.fn(), ...overrides } as CmsComponentProps;
}

const el = (container: HTMLElement, selector: string) => container.querySelector(selector) as HTMLElement | null;

// ---------------------------------------------------------------------------
// Contracts and registry
// ---------------------------------------------------------------------------

describe("home primitives: contracts and registry", () => {
  it("each new contract has its category, slots, binding and no behaviour", () => {
    expect(TextMediaContract).toMatchObject({ category: "section", slots: ["main"], dataBinding: "none" });
    expect(MenuListContract).toMatchObject({ category: "section", slots: ["main"], dataBinding: "collection" });
    expect(CtaBannerContract).toMatchObject({ category: "section", slots: ["main"], dataBinding: "none" });
    expect(FloatingContactContract).toMatchObject({ category: "layout", slots: ["footer"], dataBinding: "none" });
    for (const contract of [TextMediaContract, MenuListContract, CtaBannerContract, FloatingContactContract])
      expect(contract.declaredBehaviors).toEqual([]);
  });

  it("the registry has 24 keys, builds without collision and refuses each new key as an extension", () => {
    expect(Object.keys(V1_COMPONENT_CONTRACTS)).toHaveLength(24);
    const registry = createRegistry(V1_COMPONENT_CONTRACTS);
    expect(registry.size).toBe(24);
    for (const key of ["TextMedia", "MenuList", "CtaBanner", "FloatingContact"]) {
      expect(registry.get(key)).toBeDefined();
      expect(() => extendRegistry(registry, { [key]: TextMediaContract })).toThrow(RegistryCollisionError);
    }
  });

  it("every new component is exported from the components entry", () => {
    for (const key of ["TextMedia", "MenuList", "CtaBanner", "FloatingContact", "ItemShowcase"])
      expect(typeof (Components as Record<string, unknown>)[key]).toBe("function");
  });

  it("accepts the documented props and refuses wrong types", () => {
    expect(
      TextMediaContract.configSchema.safeParse({
        heading: "h",
        paragraphs: ["p"],
        image: { src: "/a.png", alt: "a" },
        imagePosition: "left",
        tags: ["t"],
        links: [{ label: "l", href: "/x" }],
      }).success,
    ).toBe(true);
    expect(TextMediaContract.configSchema.safeParse({ heading: "h", paragraphs: "p" }).success).toBe(false);
    expect(
      TextMediaContract.configSchema.safeParse({ heading: "h", paragraphs: [], imagePosition: "top" }).success,
    ).toBe(false);
    expect(
      MenuListContract.configSchema.safeParse({
        heading: "m",
        tabs: [{ label: "A", value: "a" }],
        tabField: "group",
        locale: "en",
        currency: "EUR",
        showImages: false,
        showDescription: false,
        items: [{ group: "a", name: "n", price: 1, extra: "kept" }],
      }).success,
    ).toBe(true);
    expect(MenuListContract.configSchema.safeParse({ heading: "m", tabs: [{ label: "A" }] }).success).toBe(false);
    expect(MenuListContract.configSchema.safeParse({ heading: "m", tabs: [], items: [{ name: "n" }] }).success).toBe(
      false,
    );
    expect(CtaBannerContract.configSchema.safeParse({ title: "t", ctaLabel: "c", ctaHref: "/c" }).success).toBe(true);
    expect(CtaBannerContract.configSchema.safeParse({ title: "t", ctaLabel: 3 }).success).toBe(false);
    // Like every other contract, an empty prop set is valid; the component handles absent content.
    for (const contract of [
      TextMediaContract,
      MenuListContract,
      CtaBannerContract,
      FloatingContactContract,
      ItemShowcaseContract,
    ])
      expect(contract.configSchema.safeParse({}).success).toBe(true);
    expect(FloatingContactContract.configSchema.safeParse({ href: "/c", label: "l", icon: "mail" }).success).toBe(true);
    expect(FloatingContactContract.configSchema.safeParse({ href: "/c", label: "l", icon: "fax" }).success).toBe(false);
    expect(FloatingContactContract.configSchema.safeParse({ href: "/c", label: "l", surface: "primary" }).success).toBe(
      true,
    );
    expect(FloatingContactContract.configSchema.safeParse({ href: "/c", label: "l", surface: "bogus" }).success).toBe(
      false,
    );
  });

  it("the additive props are optional and typed; the old props still parse", () => {
    expect(HeroCarouselContract.configSchema.safeParse({ autoplay: true, height: "50vh" }).success).toBe(true);
    expect(
      HeroCarouselContract.configSchema.safeParse({
        arrows: true,
        prevLabel: "p",
        nextLabel: "n",
        overlay: { title: "t", align: "bottom-left" },
      }).success,
    ).toBe(true);
    expect(HeroCarouselContract.configSchema.safeParse({ overlay: { align: "right" } }).success).toBe(false);
    expect(PhotoGalleryContract.configSchema.safeParse({ initialVisibleCount: 6 }).success).toBe(true);
    expect(PhotoGalleryContract.configSchema.safeParse({ columns: 3, sections: [{ images: [] }] }).success).toBe(true);
    expect(PhotoGalleryContract.configSchema.safeParse({ columns: 0 }).success).toBe(false);
    expect(PhotoGalleryContract.configSchema.safeParse({ columns: 7 }).success).toBe(false);
    expect(PhotoGalleryContract.configSchema.safeParse({ columns: 2.5 }).success).toBe(false);
    expect(EventGridContract.configSchema.safeParse({ heading: "h" }).success).toBe(true);
    expect(
      EventGridContract.configSchema.safeParse({ moreLink: { label: "l", href: "/x" }, moreLinkPosition: "bottom" })
        .success,
    ).toBe(true);
    expect(EventGridContract.configSchema.safeParse({ moreLink: { label: "l" } }).success).toBe(false);
    expect(EventGridContract.configSchema.safeParse({ moreLinkPosition: "top" }).success).toBe(false);
    expect(
      SiteFooterContract.configSchema.safeParse({ brandName: "b", social: [{ platform: "p", url: "u" }] }).success,
    ).toBe(true);
    expect(
      SiteFooterContract.configSchema.safeParse({
        hours: [{ day: "d", value: "v" }],
        hoursHeading: "h",
        about: ["a"],
        social: [{ platform: "p", url: "u", icon: "youtube" }],
      }).success,
    ).toBe(true);
    expect(
      SiteFooterContract.configSchema.safeParse({ social: [{ platform: "p", url: "u", icon: "mastodon" }] }).success,
    ).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// TextMedia
// ---------------------------------------------------------------------------

describe("TextMedia", () => {
  const base = {
    heading: "About",
    paragraphs: ["One.", "Two."],
    image: { src: "/img/a.png", alt: "A placeholder" },
    tags: ["Alpha", "Beta"],
    links: [
      { label: "Inside", href: "/inside" },
      { label: "Outside", href: "https://example.test/x" },
    ],
  };

  it("renders an h2, the paragraphs in order, tags as a plain list and links as anchors", () => {
    const { container } = render(createElement(TextMedia, props(base)));
    expect(screen.getByRole("heading", { level: 2, name: "About" })).toBeTruthy();
    expect([...container.querySelectorAll("p")].map((p) => p.textContent).slice(0, 2)).toEqual(["One.", "Two."]);
    const tags = [...container.querySelectorAll("ul li")].map((li) => li.textContent);
    expect(tags).toEqual(["Alpha", "Beta"]);
    expect(container.querySelectorAll("button")).toHaveLength(0);
    const inside = screen.getByRole("link", { name: "Inside" });
    expect(inside.getAttribute("href")).toBe("/inside");
    expect(inside.getAttribute("target")).toBeNull();
    const outside = screen.getByRole("link", { name: "Outside" });
    expect(outside.getAttribute("target")).toBe("_blank");
    expect(outside.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("puts the image on the right by default and on the left when asked, with its alt", () => {
    const right = render(createElement(TextMedia, props(base)));
    const grid = right.container.querySelector("section > div")!;
    expect(grid.firstElementChild!.tagName).toBe("DIV");
    expect(grid.lastElementChild!.tagName).toBe("IMG");
    expect(screen.getByAltText("A placeholder").getAttribute("width")).toBeTruthy();
    cleanup();
    const left = render(createElement(TextMedia, props({ ...base, imagePosition: "left" })));
    const leftGrid = left.container.querySelector("section > div")!;
    expect(leftGrid.firstElementChild!.tagName).toBe("IMG");
  });

  it("without an image renders text only", () => {
    const { container } = render(createElement(TextMedia, props({ heading: "Only text", paragraphs: ["p"] })));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("ul")).toBeNull();
  });

  it("shows loading and error states", () => {
    const loading = render(createElement(TextMedia, props({ __loading: true })));
    expect(el(loading.container, "[aria-busy]")).toBeTruthy();
    cleanup();
    render(createElement(TextMedia, props({ __error: "boom" })));
    expect(screen.getByRole("alert").textContent).toBe("boom");
  });
});

// ---------------------------------------------------------------------------
// MenuList
// ---------------------------------------------------------------------------

describe("MenuList", () => {
  const tabs = [
    { label: "Starters", value: "starters" },
    { label: "Mains", value: "mains" },
  ];
  const rows = [
    { group: "starters", name: "Soup", price: 6.5, order: 2, description: "Warm soup", image: "/img/soup.png" },
    { group: "starters", name: "Bread", price: 3, order: 1, origin: "Local" },
    { group: "starters", name: "Apple", price: 4 },
    { group: "mains", name: "Stew", price: 14, order: 1 },
    { group: "desserts", name: "Cake", price: 5 },
  ];
  const names = (container: HTMLElement) =>
    [...container.querySelectorAll("li p:first-child")].map((p) => p.textContent);

  it("one tab per entry filters the rows and sorts by order then name", () => {
    const { container } = render(createElement(MenuList, props({ heading: "Menu", tabs, items: rows })));
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Starters", "Mains"]);
    // Bread (order 1), Soup (order 2), then Apple (no order).
    expect(names(container)).toEqual(["Bread", "Soup", "Apple"]);
    fireEvent.click(screen.getByRole("tab", { name: "Mains" }));
    expect(names(container)).toEqual(["Stew"]);
    expect(screen.getByRole("tab", { name: "Mains" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel")).toBeTruthy();
  });

  it("reads rows from __data and filters on another tabField", () => {
    const data = [
      { group: "x", kind: "hot", name: "Tea", price: 2 },
      { group: "x", kind: "cold", name: "Juice", price: 3 },
    ];
    const { container } = render(
      createElement(
        MenuList,
        props({ heading: "Drinks", tabs: [{ label: "Hot", value: "hot" }], tabField: "kind", __data: data }),
      ),
    );
    expect(names(container)).toEqual(["Tea"]);
  });

  it("formats the price with Intl.NumberFormat, or shows the number as given without a currency", () => {
    const withCurrency = render(
      createElement(MenuList, props({ heading: "m", tabs, items: rows, locale: "en-GB", currency: "EUR" })),
    );
    expect(within(withCurrency.container).getByText("€3.00")).toBeTruthy();
    expect(within(withCurrency.container).getByText("€6.50")).toBeTruthy();
    cleanup();
    const plain = render(createElement(MenuList, props({ heading: "m", tabs, items: rows })));
    expect(within(plain.container).getByText("6.5")).toBeTruthy();
    cleanup();
    const bad = render(createElement(MenuList, props({ heading: "m", tabs, items: rows, currency: "not-a-code" })));
    expect(within(bad.container).getByText("6.5")).toBeTruthy();
  });

  it("changes tab with the arrow keys, Home and End", () => {
    render(createElement(MenuList, props({ heading: "m", tabs, items: rows })));
    const first = screen.getByRole("tab", { name: "Starters" });
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Mains" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Mains" }).getAttribute("tabindex")).toBe("0");
    expect(first.getAttribute("tabindex")).toBe("-1");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Mains" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Starters" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Starters" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "Mains" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Mains" }), { key: "Home" });
    expect(screen.getByRole("tab", { name: "Starters" }).getAttribute("aria-selected")).toBe("true");
  });

  it("showImages and showDescription switch the optional parts off", () => {
    const on = render(createElement(MenuList, props({ heading: "m", tabs, items: rows })));
    expect(on.container.querySelector("img")).toBeTruthy();
    expect(within(on.container).getByText("Warm soup")).toBeTruthy();
    cleanup();
    const off = render(
      createElement(MenuList, props({ heading: "m", tabs, items: rows, showImages: false, showDescription: false })),
    );
    expect(off.container.querySelector("img")).toBeNull();
    expect(within(off.container).queryByText("Warm soup")).toBeNull();
  });

  it("shows loading, error and empty states like EventGrid", () => {
    const loading = render(createElement(MenuList, props({ __loading: true })));
    expect(el(loading.container, "[aria-busy]")).toBeTruthy();
    cleanup();
    render(createElement(MenuList, props({ __error: "boom" })));
    expect(screen.getByRole("alert").textContent).toBe("boom");
    cleanup();
    const empty = render(
      createElement(MenuList, props({ heading: "m", tabs, items: [], emptyMessage: "Nothing today" })),
    );
    expect(within(empty.container).getByText("Nothing today")).toBeTruthy();
    cleanup();
    const none = render(createElement(MenuList, props({ heading: "m", tabs: [], items: [] })));
    expect(within(none.container).getByText("No items to display.")).toBeTruthy();
  });

  it("without tabs every row is shown, ordered by order then name, with no tablist", () => {
    const { container } = render(createElement(MenuList, props({ heading: "m", items: rows })));
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.querySelector('[role="tabpanel"]')).toBeNull();
    // Bread (1), Stew (1), Soup (2), then the rows without an order by name: Apple, Cake.
    expect(names(container)).toEqual(["Bread", "Stew", "Soup", "Apple", "Cake"]);
    expect(rows[0]!.name).toBe("Soup");
  });
});

// ---------------------------------------------------------------------------
// CtaBanner
// ---------------------------------------------------------------------------

describe("CtaBanner", () => {
  it("renders the title as h2, the lines, the image and one anchor", () => {
    const { container } = render(
      createElement(
        CtaBanner,
        props({
          title: "Book",
          lines: ["Line one", "Line two"],
          image: { src: "/img/b.png", alt: "Banner placeholder" },
          ctaLabel: "Reserve",
          ctaHref: "/reserve",
        }),
      ),
    );
    expect(screen.getByRole("heading", { level: 2, name: "Book" })).toBeTruthy();
    expect(screen.getByText("Line one")).toBeTruthy();
    expect(screen.getByText("Line two")).toBeTruthy();
    expect(screen.getByAltText("Banner placeholder")).toBeTruthy();
    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute("href")).toBe("/reserve");
    expect(links[0]!.getAttribute("target")).toBeNull();
  });

  it("opens an external target in a new tab without an opener", () => {
    render(createElement(CtaBanner, props({ title: "t", ctaLabel: "Go", ctaHref: "https://example.test/go" })));
    const link = screen.getByRole("link", { name: "Go" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("shows loading and error states", () => {
    const loading = render(createElement(CtaBanner, props({ __loading: true })));
    expect(el(loading.container, "[aria-busy]")).toBeTruthy();
    cleanup();
    render(createElement(CtaBanner, props({ __error: "boom" })));
    expect(screen.getByRole("alert").textContent).toBe("boom");
  });
});

// ---------------------------------------------------------------------------
// FloatingContact
// ---------------------------------------------------------------------------

describe("FloatingContact", () => {
  it("is one fixed bottom-right anchor named by aria-label with a hidden inline icon and a focus rule", () => {
    const { container } = render(
      createElement(
        FloatingContact,
        props({ href: "https://chat.example.test/x", label: "Contact us", icon: "whatsapp" }),
      ),
    );
    const link = screen.getByRole("link", { name: "Contact us" });
    expect(link.getAttribute("aria-label")).toBe("Contact us");
    expect(link.style.position).toBe("fixed");
    expect(link.style.right).toBe("1rem");
    expect(link.style.bottom).toBe("1rem");
    expect(link.getAttribute("target")).toBe("_blank");
    const svg = link.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(container.querySelector("style")!.textContent).toContain(":focus-visible{outline:");
  });

  it("uses a phone icon by default, a mailto link without a new tab, and renders nothing without href or label", () => {
    const { container } = render(
      createElement(FloatingContact, props({ href: "mailto:a@example.test", label: "Mail" })),
    );
    const link = screen.getByRole("link", { name: "Mail" });
    expect(link.getAttribute("target")).toBeNull();
    expect(link.querySelector("svg")).toBeTruthy();
    cleanup();
    const none = render(createElement(FloatingContact, props({ label: "x" })));
    expect(none.container.innerHTML).toBe("");
    expect(container).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// HeroCarousel
// ---------------------------------------------------------------------------

describe("HeroCarousel additive props", () => {
  const slides = [
    { desktopImage: "/img/1.png", alt: "One" },
    { desktopImage: "/img/2.png", alt: "Two" },
  ];
  const overlay = { title: "Welcome", tagline: "Hello", ctaLabel: "Go", ctaHref: "/go" };

  it("the overlay is no longer aria-hidden: the h1, the tagline and the link are reachable", () => {
    const { container } = render(createElement(HeroCarousel, props({ slides, overlay })));
    expect(container.querySelector("[aria-hidden]")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Welcome" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go" })).toBeTruthy();
  });

  it("with none of the new props the markup equals the markup with the defaults spelled out", () => {
    const plain = render(createElement(HeroCarousel, props({ slides, overlay }))).container.innerHTML;
    cleanup();
    const explicit = render(
      createElement(HeroCarousel, props({ slides, overlay: { ...overlay, align: "center" }, arrows: false })),
    ).container.innerHTML;
    expect(explicit).toBe(plain);
    expect(plain).not.toContain("Previous slide");
  });

  it("align bottom-left puts the overlay at the bottom left", () => {
    const { container } = render(
      createElement(HeroCarousel, props({ slides, overlay: { ...overlay, align: "bottom-left" } })),
    );
    const box = screen.getByRole("heading", { level: 1 }).parentElement!;
    expect(box.style.alignItems).toBe("flex-start");
    expect(box.style.justifyContent).toBe("flex-end");
    expect(box.style.textAlign).toBe("left");
    expect(container).toBeTruthy();
  });

  it("arrows add two labelled buttons that change the slide, with default and custom labels", () => {
    render(createElement(HeroCarousel, props({ slides, autoplay: false, arrows: true })));
    const label = () => screen.getByRole("group").getAttribute("aria-label");
    expect(label()).toBe("Slide 1 of 2");
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(label()).toBe("Slide 2 of 2");
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(label()).toBe("Slide 1 of 2");
    fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(label()).toBe("Slide 2 of 2");
    cleanup();
    render(
      createElement(
        HeroCarousel,
        props({ slides, autoplay: false, arrows: true, prevLabel: "Back", nextLabel: "Forward" }),
      ),
    );
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Forward" })).toBeTruthy();
  });

  it("no arrows by default and none for a single slide", () => {
    render(createElement(HeroCarousel, props({ slides })));
    expect(screen.queryByRole("button", { name: "Next slide" })).toBeNull();
    cleanup();
    render(createElement(HeroCarousel, props({ slides: [slides[0]], arrows: true })));
    expect(screen.queryByRole("button", { name: "Next slide" })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// PhotoGallery
// ---------------------------------------------------------------------------

describe("PhotoGallery additive props", () => {
  const images = [1, 2, 3, 4].map((n) => ({ src: `/img/${n}.png`, alt: `Photo ${n}` }));
  // The DOM serializes calc() in its simplified form, so compare against the expected template read back the same way.
  const columnsTemplate = (n: number) => {
    const probe = document.createElement("div");
    probe.style.gridTemplateColumns = `repeat(auto-fill, minmax(max(140px, calc((100% - ${n - 1} * 0.5rem) / ${n} - 1px)), 1fr))`;
    expect(probe.style.gridTemplateColumns).not.toBe("");
    return probe.style.gridTemplateColumns;
  };

  it("columns gives exactly that many equal columns", () => {
    const { container } = render(
      createElement(
        PhotoGallery,
        props({
          columns: 3,
          sections: [{ title: "T", images }],
          imageLoader: (src: string, width: number) => `${src}?w=${width}`,
        }),
      ),
    );
    const grid = container.querySelector("img")!.parentElement!;
    // Each track is at least 140px and at least an Nth of the row, so N columns fit when the width allows and fewer
    // wrap on narrow screens (390px: two columns at most, whatever N is).
    expect(grid.style.gridTemplateColumns).toBe(columnsTemplate(3));
    expect(container.querySelector("img")!.getAttribute("sizes")).toBe("(max-width: 768px) 50vw, 34vw");
  });

  it("columns for each count in 1-6 are clamped and the template follows the count", () => {
    for (const [given, used] of [
      [1, 1],
      [6, 6],
      [9, 6],
      [0, 1],
    ] as const) {
      const { container } = render(createElement(PhotoGallery, props({ columns: given, sections: [{ images }] })));
      expect(container.querySelector("img")!.parentElement!.style.gridTemplateColumns).toBe(columnsTemplate(used));
      cleanup();
    }
  });

  it("a section without a title, or with an empty one, renders no h3", () => {
    const none = render(createElement(PhotoGallery, props({ sections: [{ images }, { title: "", images }] })));
    expect(none.container.querySelectorAll("h3")).toHaveLength(0);
    cleanup();
    const titled = render(createElement(PhotoGallery, props({ sections: [{ title: "Titled", images }] })));
    expect(titled.container.querySelectorAll("h3")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 3, name: "Titled" })).toBeTruthy();
  });

  it("without columns the responsive grid is unchanged", () => {
    const { container } = render(createElement(PhotoGallery, props({ sections: [{ title: "T", images }] })));
    const grid = container.querySelector("img")!.parentElement!;
    expect(grid.style.gridTemplateColumns).toBe("repeat(auto-fill, minmax(min(100%, 200px), 1fr))");
  });
});

// ---------------------------------------------------------------------------
// EventGrid
// ---------------------------------------------------------------------------

describe("EventGrid more link", () => {
  const items = [{ id: "e1", title: "Synthetic evening", date: "2026-12-20" }];
  const moreLink = { label: "See all", href: "/agenda" };

  it("heading position (the default) keeps the link in the heading row", () => {
    const { container } = render(createElement(EventGrid, props({ heading: "Upcoming", items, moreLink })));
    const row = screen.getByRole("heading", { level: 2 }).parentElement!;
    expect(within(row).getByRole("link", { name: "See all" })).toBeTruthy();
    expect(container.querySelectorAll("a[href='/agenda']")).toHaveLength(1);
  });

  it("bottom position renders the link centred below the grid, not in the heading row", () => {
    const { container } = render(
      createElement(EventGrid, props({ heading: "Upcoming", items, moreLink, moreLinkPosition: "bottom" })),
    );
    const row = screen.getByRole("heading", { level: 2 }).parentElement!;
    expect(within(row).queryByRole("link", { name: "See all" })).toBeNull();
    const link = screen.getByRole("link", { name: "See all" });
    expect(link.parentElement!.style.textAlign).toBe("center");
    const section = container.querySelector("section")!;
    expect(section.lastElementChild).toBe(link.parentElement);
    expect(container.querySelectorAll("a[href='/agenda']")).toHaveLength(1);
  });

  it("bottom position without a heading shows no heading row, and an empty grid still shows the link", () => {
    const { container } = render(createElement(EventGrid, props({ items: [], moreLink, moreLinkPosition: "bottom" })));
    expect(container.querySelector("h2")).toBeNull();
    expect(screen.getByRole("link", { name: "See all" })).toBeTruthy();
  });

  it("an external moreLink opens in a new tab without an opener in both positions; an internal one does not", () => {
    const external = { label: "Outside", href: "https://example.test/all" };
    for (const moreLinkPosition of ["heading", "bottom"] as const) {
      render(createElement(EventGrid, props({ heading: "H", items, moreLink: external, moreLinkPosition })));
      const link = screen.getByRole("link", { name: "Outside" });
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      cleanup();
      render(createElement(EventGrid, props({ heading: "H", items, moreLink, moreLinkPosition })));
      expect(screen.getByRole("link", { name: "See all" }).getAttribute("target")).toBeNull();
      cleanup();
    }
  });

  it("an invalid moreLink is refused by validation with INVALID_PROPS", () => {
    const doc = structuredClone(composition) as typeof composition;
    const agenda = doc.pages[0]!.sections.find((section) => section.id === "agenda")!;
    (agenda.props as Record<string, unknown>).moreLink = { label: "only a label" };
    const result = validate(doc, { registry: createRegistry(V1_COMPONENT_CONTRACTS) });
    expect(result.valid).toBe(false);
    expect(result.errors.map((error) => error.code)).toContain("INVALID_PROPS");
  });
});

// ---------------------------------------------------------------------------
// SiteFooter
// ---------------------------------------------------------------------------

describe("SiteFooter additive props", () => {
  const base = { brandName: "Synthetic Place", quickLinks: [{ label: "Menu", href: "/menu" }] };

  it("renders hours as a two-column definition list and the about paragraphs", () => {
    const { container } = render(
      createElement(
        SiteFooter,
        props({
          ...base,
          hoursHeading: "Hours",
          hours: [
            { day: "Mon", value: "09:00" },
            { day: "Sat", value: "10:00" },
          ],
          about: ["First about paragraph.", "Second about paragraph."],
        }),
      ),
    );
    expect(screen.getByRole("heading", { level: 3, name: "Hours" })).toBeTruthy();
    expect([...container.querySelectorAll("dt")].map((dt) => dt.textContent)).toEqual(["Mon", "Sat"]);
    expect([...container.querySelectorAll("dd")].map((dd) => dd.textContent)).toEqual(["09:00", "10:00"]);
    expect(screen.getByText("First about paragraph.")).toBeTruthy();
    expect(screen.getByText("Second about paragraph.")).toBeTruthy();
  });

  it("a social entry with an icon shows a hidden svg and keeps the platform name as the accessible name", () => {
    render(
      createElement(
        SiteFooter,
        props({
          ...base,
          social: [
            { platform: "Instagram", url: "https://social.example.test/a", icon: "instagram" },
            { platform: "Other", url: "https://social.example.test/b" },
          ],
        }),
      ),
    );
    const withIcon = screen.getByRole("link", { name: "Instagram" });
    expect(withIcon.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    expect(withIcon.textContent).toBe("");
    const plain = screen.getByRole("link", { name: "Other" });
    expect(plain.querySelector("svg")).toBeNull();
    expect(plain.textContent).toBe("Other");
  });

  it("without the new props the footer renders no hours and no about block", () => {
    const { container } = render(createElement(SiteFooter, props(base)));
    expect(container.querySelector("dl")).toBeNull();
    expect(container.querySelector("[data-footer-about]")).toBeNull();
    expect(container.querySelector("[data-footer-hours]")).toBeNull();
  });

  it("only hours or only about is enough content to leave the empty state", () => {
    render(createElement(SiteFooter, props({ hours: [{ day: "Mon", value: "09:00" }] })));
    expect(screen.queryByText("No footer content configured.")).toBeNull();
    cleanup();
    render(createElement(SiteFooter, props({ about: ["Text."] })));
    expect(screen.queryByText("No footer content configured.")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

describe("synthetic home composition", () => {
  const registry = createRegistry(V1_COMPONENT_CONTRACTS);

  it("validates with no error and uses the four new keys", () => {
    const result = validate(composition, { registry });
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    const keys = composition.pages[0]!.sections.map((section) => section.type);
    for (const key of ["TextMedia", "MenuList", "CtaBanner", "FloatingContact"]) expect(keys).toContain(key);
  });

  it("the same page with a wrong prop type is refused with INVALID_PROPS", () => {
    const doc = structuredClone(composition) as typeof composition;
    const menu = doc.pages[0]!.sections.find((section) => section.id === "menu")!;
    (menu.props as Record<string, unknown>).showImages = "yes";
    (doc.pages[0]!.sections.find((section) => section.id === "strip")!.props as Record<string, unknown>).columns = 9;
    const result = validate(doc, { registry });
    const codes = result.errors.map((error) => error.code);
    expect(codes.filter((code) => code === "INVALID_PROPS")).toHaveLength(2);
  });

  it("resolves and renders through PlanRenderer with bound data", () => {
    const plan = resolve(composition as never, "/", registry);
    expect(plan.diagnostics).toEqual([]);
    const withData = {
      ...plan,
      slots: plan.slots.map((slot) => ({
        ...slot,
        instances: slot.instances.map((instance) => ({
          ...instance,
          props:
            instance.sectionId === "agenda"
              ? { ...instance.props, __data: [{ id: "e1", title: "Synthetic evening", date: "2026-12-20" }] }
              : instance.sectionId === "menu"
                ? {
                    ...instance.props,
                    __data: [{ group: "starters", name: "Synthetic soup", price: 6.5, order: 1 }],
                  }
                : instance.props,
        })),
      })),
    };
    const components: ComponentMap = {};
    for (const [name, value] of Object.entries(Components))
      if (typeof value === "function" && /^[A-Z]/.test(name)) (components as Record<string, unknown>)[name] = value;
    const services = {
      resolveBinding: vi.fn().mockResolvedValue(null),
      loadContent: vi.fn().mockResolvedValue(null),
      writeDocument: vi.fn().mockResolvedValue(undefined),
    };
    const tree: ReactNode = createElement(CmsProvider, {
      tenant: composition as never,
      services,
      environment: { toast: vi.fn() },
      children: createElement(PlanRenderer, { plan: withData as never, components }),
    });
    const { container } = render(tree as never);
    expect(container.querySelector('[data-section-id="about"]')).toBeTruthy();
    // A section with a surface sits in its wrapper; one without does not.
    expect(container.querySelector('[data-cms-surface="dark"] [data-section-id="about"]')).toBeTruthy();
    expect(container.querySelector('[data-cms-surface="light"] [data-section-id="booking"]')).toBeTruthy();
    expect(container.querySelector('[data-cms-surface] [data-section-id="menu"]')).toBeNull();
    expect(within(container).getByText("Synthetic soup")).toBeTruthy();
    expect(within(container).getByText("Synthetic evening")).toBeTruthy();
    expect(within(container).getByRole("link", { name: "Contact us" })).toBeTruthy();
    expect(container.querySelector('[data-section-id="footer"] dl')).toBeTruthy();
  });
});
