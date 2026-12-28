// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CtaBanner,
  EventGrid,
  FaqAccordion,
  FloatingContact,
  ItemShowcase,
  PhotoGallery,
  TextMedia,
} from "../../src/react/components/index.js";
import type { CmsComponentProps } from "../../src/react/components/helpers.js";

afterEach(cleanup);

const IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64'%3E%3Crect width='64' height='64' fill='%23557799'/%3E%3C/svg%3E";

function props(overrides: Record<string, unknown> = {}): CmsComponentProps {
  return { sectionId: "s", dispatch: vi.fn(), ...overrides } as CmsComponentProps;
}

function htmlOf(node: { container: HTMLElement }): string {
  return node.container.innerHTML;
}

// Every value of every new enum/boolean prop is rendered directly here. The separate schema and annotation tests
// stay in v1-contracts/component-authoring; the legacy goldens stay in photo-gallery-legacy and footer-location.
describe("layout option value matrix", () => {
  describe("PhotoGallery", () => {
    const images = [
      { src: IMAGE, alt: "One" },
      { src: IMAGE, alt: "Two" },
    ];
    const gallery = (extra: Record<string, unknown> = {}) =>
      render(createElement(PhotoGallery, props({ sections: [{ title: "Gallery", images }], ...extra })));
    const firstImage = (container: HTMLElement) => container.querySelector("img")!;

    it.each([
      ["none", "0px"],
      ["sm", "0.25rem"],
      ["md", "0.5rem"],
    ])("gap %s sets the grid gap", (gap, expected) => {
      const { container } = gallery({ gap });
      expect((container.querySelector("section > div > div") as HTMLElement).style.gap).toBe(expected);
    });

    it.each([
      [true, "0.375rem"],
      [false, "0px"],
    ])("rounded %s sets the thumbnail corner", (rounded, expected) => {
      const { container } = gallery({ rounded });
      expect(firstImage(container).style.borderRadius).toBe(expected);
    });

    it.each([
      ["auto", "", "10rem"],
      ["square", "1 / 1", "auto"],
      ["portrait", "3 / 4", "auto"],
      ["landscape", "4 / 3", "auto"],
    ])("aspect %s sets the thumbnail shape", (aspect, ratio, height) => {
      const { container } = gallery({ aspect });
      expect(firstImage(container).style.aspectRatio).toBe(ratio);
      expect(firstImage(container).style.height).toBe(height);
    });

    it("omits the new responsive markup when only legacy props are used", () => {
      const { container } = gallery({ columns: 4 });
      expect(container.querySelector("[data-photo-gallery-columns]")).toBeNull();
      expect(container.querySelector("style[data-photo-gallery-style]")).toBeNull();
    });
  });

  describe("TextMedia", () => {
    const base = {
      heading: "Title",
      paragraphs: ["Body"],
      image: { src: IMAGE, alt: "Synthetic" },
    };
    const media = (extra: Record<string, unknown> = {}) =>
      render(createElement(TextMedia, props({ ...base, ...extra })));
    const gridOf = (container: HTMLElement) => container.querySelector("section > div") as HTMLElement;

    it.each([
      ["1:1", "minmax(0, 1fr) minmax(0, 1fr)"],
      ["3:2", "minmax(0, 3fr) minmax(0, 2fr)"],
      ["2:1", "minmax(0, 2fr) minmax(0, 1fr)"],
    ])("columns %s sets the text:media tracks", (columns, expected) => {
      const { container } = media({ columns });
      const grid = gridOf(container);
      expect(grid.style.gridTemplateColumns.replace(/0px/g, "0")).toBe(expected);
      expect(grid.getAttribute("data-text-media-columns")).toBe("true");
      expect(container.querySelector("style[data-text-media-columns]")!.textContent).toContain("max-width:768px");
    });

    it.each(["start", "center"])("align %s sets the column alignment", (align) => {
      const { container } = media({ align });
      expect(gridOf(container).style.alignItems).toBe(align);
    });

    it.each([
      ["start", "left", true],
      ["end", "right", false],
    ])("mediaSide %s places the media", (mediaSide, position, mediaFirst) => {
      const { container } = media({ mediaSide });
      const grid = gridOf(container);
      expect(grid.getAttribute("data-media-side")).toBe(mediaSide);
      expect(grid.getAttribute("data-image-position")).toBe(position);
      expect(grid.firstElementChild!.tagName === "IMG").toBe(mediaFirst);
    });

    it("omits mediaSide/columns markup and keeps the default center/auto-fit layout", () => {
      const { container } = media();
      const grid = gridOf(container);
      expect(grid.hasAttribute("data-media-side")).toBe(false);
      expect(grid.hasAttribute("data-text-media-columns")).toBe(false);
      expect(container.querySelector("style[data-text-media-columns]")).toBeNull();
      expect(grid.style.alignItems).toBe("center");
      expect(grid.style.gridTemplateColumns).toContain("auto-fit");
    });
  });

  describe("CtaBanner", () => {
    const base = {
      title: "Title",
      lines: ["Line"],
      image: { src: IMAGE, alt: "Synthetic" },
      ctaLabel: "Go",
      ctaHref: "/go",
    };

    it("layout split keeps the CTA in the text column and equals omission", () => {
      const explicit = render(createElement(CtaBanner, props({ ...base, layout: "split" })));
      const row = explicit.container.querySelector("section > div") as HTMLElement;
      expect(row.children).toHaveLength(2);
      expect(row.firstElementChild!.textContent).toContain("Go");
      expect(row.children[1]!.tagName).toBe("IMG");
      const explicitHtml = htmlOf(explicit);
      cleanup();
      expect(htmlOf(render(createElement(CtaBanner, props(base))))).toBe(explicitHtml);
    });

    it("layout strip puts the CTA after the text surface and image", () => {
      const { container } = render(createElement(CtaBanner, props({ ...base, layout: "strip" })));
      const row = container.querySelector("section > div") as HTMLElement;
      expect(row.children).toHaveLength(3);
      expect(row.children[2]!.tagName).toBe("A");
      expect(row.children[2]!.textContent).toBe("Go");
      expect(row.style.gridTemplateColumns).toContain("240px");
    });
  });

  describe("FloatingContact", () => {
    const contact = { href: "/contact", label: "Contact" };

    it.each([
      ["md", "3.5rem"],
      ["lg", "4.5rem"],
    ])("size %s sets the button diameter", (size, diameter) => {
      const { container } = render(createElement(FloatingContact, props({ ...contact, size })));
      const link = container.querySelector("a")!;
      expect(link.style.width).toBe(diameter);
      expect(link.style.height).toBe(diameter);
    });

    it("size md and the omitted size produce the same markup", () => {
      const explicit = render(createElement(FloatingContact, props({ ...contact, size: "md" })));
      const explicitHtml = htmlOf(explicit);
      cleanup();
      expect(htmlOf(render(createElement(FloatingContact, props(contact))))).toBe(explicitHtml);
    });

    it.each(["primary", "secondary", "dark", "light"])("surface %s is emitted", (surface) => {
      const { container } = render(createElement(FloatingContact, props({ ...contact, surface })));
      const link = container.querySelector("a")!;
      expect(link.getAttribute("data-cms-surface")).toBe(surface);
      expect(link.style.backgroundColor).toBe("var(--cms-color-bg)");
    });

    it("omits the surface attribute by default", () => {
      const { container } = render(createElement(FloatingContact, props(contact)));
      expect(container.querySelector("a")!.hasAttribute("data-cms-surface")).toBe(false);
    });
  });

  describe("FaqAccordion", () => {
    const items = [
      { question: "Q1", answer: "A1" },
      { question: "Q2", answer: "A2" },
    ];

    it.each(["accordion", "cards"])("variant %s renders its item treatment", (variant) => {
      const { container } = render(createElement(FaqAccordion, props({ heading: "FAQ", items, variant })));
      const section = container.querySelector("section")!;
      const item = section.querySelector("div") as HTMLElement;
      expect(section.getAttribute("data-variant")).toBe(variant);
      if (variant === "accordion") {
        expect(item.style.borderBottom).toBe("1px solid var(--cms-color-border)");
        expect(item.style.borderTop).toBe("");
      } else {
        expect(item.style.border).toBe("1px solid var(--cms-color-border)");
        expect(item.style.backgroundColor).toBe("var(--cms-color-surface)");
        expect((container.querySelector("h3") as HTMLElement).style.fontFamily).toBe("var(--cms-font-heading)");
      }
    });

    it.each([
      ["none", "false"],
      ["all", "true"],
    ])("defaultOpen %s sets the initial disclosure state", (defaultOpen, expanded) => {
      const { container } = render(createElement(FaqAccordion, props({ items, defaultOpen })));
      expect(container.querySelector("section")!.getAttribute("data-default-open")).toBe(defaultOpen);
      for (const button of container.querySelectorAll("button"))
        expect(button.getAttribute("aria-expanded")).toBe(expanded);
    });

    it("omits variant/defaultOpen attributes and stays a closed accordion", () => {
      const { container } = render(createElement(FaqAccordion, props({ items })));
      const section = container.querySelector("section")!;
      expect(section.hasAttribute("data-variant")).toBe(false);
      expect(section.hasAttribute("data-default-open")).toBe(false);
      expect((section.querySelector("div") as HTMLElement).style.borderBottom).toContain("var(--cms-color-border)");
      for (const button of container.querySelectorAll("button"))
        expect(button.getAttribute("aria-expanded")).toBe("false");
    });
  });

  describe("ItemShowcase", () => {
    const fieldMap = { title: "name", description: "about", image: "picture" };
    const items = [
      { name: "One", about: "First details", picture: IMAGE },
      { name: "Two", about: "Second details", picture: IMAGE },
    ];
    const showcase = (extra: Record<string, unknown> = {}) =>
      render(createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items, ...extra })));

    it.each(["primary", "secondary", "dark", "light"])("cardSurface %s scopes the list card", (surface) => {
      const { container } = showcase({ cardSurface: surface });
      expect(container.querySelector("[data-showcase-list]")!.getAttribute("data-cms-surface")).toBe(surface);
    });

    it("omits cardSurface by default", () => {
      const { container } = showcase();
      expect(container.querySelector("[data-showcase-list]")!.hasAttribute("data-cms-surface")).toBe(false);
    });

    it.each(["start", "end"])("carouselSide %s is emitted and targets the order rule", (side) => {
      const { container } = showcase({ carouselSide: side });
      const section = container.querySelector("section")!;
      expect(section.getAttribute("data-carousel-side")).toBe(side);
      expect(container.querySelector("style")!.textContent).toContain("[data-carousel-side='end']");
    });

    it("carousel items shows the image carousel and equals omission", () => {
      const explicit = showcase({ carousel: "items" });
      expect(explicit.container.querySelector('[aria-roledescription="carousel"]')).not.toBeNull();
      expect(explicit.container.querySelector('[aria-roledescription="slide"]')!.getAttribute("aria-label")).toBe(
        "Slide 1 of 2",
      );
      const explicitHtml = htmlOf(explicit);
      explicit.rerender(createElement(ItemShowcase, props({ heading: "Showcase", fieldMap, items })));
      expect(explicit.container.querySelector('[aria-roledescription="carousel"]')).not.toBeNull();
      expect(htmlOf(explicit)).toBe(explicitHtml);
    });

    it("carousel none removes the carousel and gives the list the full width", () => {
      const { container } = showcase({ carousel: "none" });
      expect(container.querySelector('[aria-roledescription="carousel"]')).toBeNull();
      const grid = container.querySelector(".cms-item-showcase-grid") as HTMLElement;
      expect(grid.style.gridTemplateColumns.replace(/0px/g, "0")).toBe("minmax(0, 1fr)");
    });
  });

  describe("EventGrid", () => {
    const item = {
      id: "e",
      title: "Event",
      date: "2027-05-01",
      time: "20:00",
      location: "Room",
      image: IMAGE,
      link: "https://example.test/event",
    };
    const event = (extra: Record<string, unknown> = {}) =>
      render(createElement(EventGrid, props({ heading: "Events", items: [item], ...extra })));
    const gridOf = (container: HTMLElement) => container.querySelector("article")!.parentElement as HTMLElement;

    it.each([
      ["inline", true],
      ["stacked", false],
    ])("metaLayout %s controls the time line", (metaLayout, inlineTime) => {
      const { container } = event({ metaLayout });
      const paragraphs = [...container.querySelectorAll("article p")].map((node) => node.textContent ?? "");
      expect(paragraphs.some((text) => text.includes("•"))).toBe(inlineTime);
      expect(paragraphs.some((text) => text === "20:00")).toBe(!inlineTime);
    });

    it.each([
      ["auto", "auto-fill"],
      ["wide", "auto-fit"],
      ["full", "minmax(0, 1fr)"],
    ])("cardSize %s sets the card track", (cardSize, expected) => {
      const { container } = event({ cardSize });
      expect(gridOf(container).style.gridTemplateColumns.replace(/0px/g, "0")).toContain(expected);
    });

    it.each([
      ["auto", "", "12rem"],
      ["landscape", "4 / 3", "auto"],
      ["portrait", "3 / 4", "auto"],
      ["tall", "2 / 3", "auto"],
    ])("imageAspect %s sets the image shape", (imageAspect, ratio, height) => {
      const { container } = event({ imageAspect });
      const image = container.querySelector("article img") as HTMLImageElement;
      expect(image.style.aspectRatio).toBe(ratio);
      expect(image.style.height).toBe(height);
    });

    it("omits cardSize/imageAspect attributes and keeps legacy defaults", () => {
      const plain = event();
      expect(gridOf(plain.container).style.gridTemplateColumns).toContain("auto-fill");
      const image = plain.container.querySelector("article img") as HTMLImageElement;
      expect(image.style.height).toBe("12rem");
      expect(image.style.aspectRatio).toBe("");
      const plainHtml = htmlOf(plain);
      cleanup();
      const defaults = event({ metaLayout: "inline", cardSize: "auto", imageAspect: "auto" });
      expect(htmlOf(defaults)).toBe(plainHtml);
    });
  });
});
