// @vitest-environment jsdom
/**
 * Hero carousel title colour and size, arrow style and dots toggle: the component reads the theme variables with
 * today's values as fallbacks, `dots: false` removes the dots, and the engine emits the variables only for the keys
 * the theme sets. Synthetic data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { HeroCarousel } from "../../src/react/components/hero-carousel.js";
import type { CmsComponentProps } from "../../src/react/components/helpers.js";
import { HeroCarouselContract } from "../../src/registry/v1-contracts.js";
import { renderRelease } from "../../src/react/render/index.js";
import { ThemeSchema } from "../../src/schema/site-document.js";
import { inputFor } from "../render/render-helpers.js";

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

beforeEach(() => mockMatchMedia(false));
afterEach(() => cleanup());

const slides = [
  { desktopImage: "/fixtures/wide.svg", alt: "One" },
  { desktopImage: "/fixtures/tall.svg", alt: "Two" },
];
const overlay = { title: "Synthetic Place", tagline: "A placeholder tagline" };

function carousel(extra: Record<string, unknown> = {}) {
  const props = { sectionId: "hero", dispatch: vi.fn(), slides, overlay, ...extra } as CmsComponentProps;
  return render(createElement(HeroCarousel, props)).container;
}

describe("title tokens", () => {
  it("the title keeps today's inline style; the page rule for the set keys reads the variables", () => {
    const style = carousel().querySelector("h1")!.getAttribute("style")!;
    expect(style).toBe("font-size: 2.5rem; font-weight: 700; margin-bottom: 0.5rem;");
    expect(emitted({ titleColor: "#BCF86F" })).toContain(
      '[aria-roledescription="carousel"] h1{color:var(--cms-hero-title-color)!important}',
    );
    expect(emitted({ titleSize: "xl" })).toContain(
      '[aria-roledescription="carousel"] h1{font-size:var(--cms-hero-title-size)!important}',
    );
  });

  it("the rule's selector reaches the overlay title of the rendered carousel", () => {
    expect(carousel().querySelector('[aria-roledescription="carousel"] h1')!.textContent).toBe("Synthetic Place");
  });
});

describe("arrows", () => {
  it("the buttons keep the dark inline look; only `light` adds the page rule, which reaches only them", () => {
    const container = carousel({ arrows: true });
    const buttons = container.querySelectorAll<HTMLElement>(
      '[aria-roledescription="carousel"]>button:not([aria-pressed])',
    );
    expect([...buttons].map((button) => button.getAttribute("aria-label"))).toEqual(["Previous slide", "Next slide"]);
    for (const button of buttons) {
      expect(button.style.background).toBe("rgba(0, 0, 0, 0.4)");
      expect(button.style.color).toBe("rgb(255, 255, 255)");
    }
    expect(emitted({ arrows: "light" })).toContain(
      '[aria-roledescription="carousel"]>button{background:var(--cms-hero-arrow-bg)!important;color:var(--cms-hero-arrow-color)!important}',
    );
    expect(emitted({ titleColor: "#BCF86F" })).not.toContain(">button{");
  });

  it("the light style has at least 3:1 contrast between chevron and circle", () => {
    const luminance = (hex: string) => {
      const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
      const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    const html = emitted({ arrows: "light" });
    const bg = /--cms-hero-arrow-bg:(#[0-9a-f]{6})/.exec(html)![1]!;
    const color = /--cms-hero-arrow-color:(#[0-9a-f]{6})/.exec(html)![1]!;
    expect(ratio(bg, color)).toBeGreaterThanOrEqual(3);
  });
});

describe("dots", () => {
  const dotsIn = (container: HTMLElement) => container.querySelectorAll("[role=tab]");

  it("show by default with two or more slides", () => {
    expect(dotsIn(carousel())).toHaveLength(2);
    cleanup();
    expect(dotsIn(carousel({ dots: true }))).toHaveLength(2);
  });

  it("`dots: false` renders no dot buttons and keeps the arrows and the keyboard working", () => {
    const container = carousel({ dots: false, arrows: true });
    expect(dotsIn(container)).toHaveLength(0);
    expect(container.querySelector("[role=tablist]")).toBeNull();
    const label = () => container.querySelector("[role=group]")!.getAttribute("aria-label");
    expect(label()).toBe("Slide 1 of 2");
    fireEvent.click(container.querySelector("button[aria-label='Next slide']")!);
    expect(label()).toBe("Slide 2 of 2");
    fireEvent.keyDown(container.querySelector("section")!, { key: "ArrowLeft" });
    expect(label()).toBe("Slide 1 of 2");
  });

  it("the contract accepts a boolean `dots` and refuses anything else", () => {
    expect(HeroCarouselContract.configSchema.safeParse({ dots: false }).success).toBe(true);
    expect(HeroCarouselContract.configSchema.safeParse({ dots: "no" }).success).toBe(false);
  });
});

describe("reduced motion", () => {
  it("the slide change stays instant when the visitor prefers reduced motion", () => {
    mockMatchMedia(true);
    const container = carousel({ dots: false });
    expect(container.querySelector("section")!.getAttribute("data-reduced-motion")).toBe("true");
    expect(container.querySelector<HTMLElement>("[role=group]")!.style.transition).toBe("none");
  });
});

function emitted(hero?: Record<string, unknown>): string {
  const document = inputFor("tenant-a").document as Record<string, any>;
  if (hero) document.site.theme = { hero };
  const result = renderRelease(inputFor("tenant-a", { document }));
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  const theme = result.files.find((file) => file.path === "/_cms/theme.css")!;
  return new TextDecoder().decode(theme.content);
}

describe("theme.hero", () => {
  it("emits the variables only for the keys that are set", () => {
    expect(emitted()).not.toContain("--cms-hero");
    expect(emitted()).not.toContain("carousel");
    expect(emitted({ titleColor: "#BCF86F" })).toContain("--cms-hero-title-color:#BCF86F");
    expect(emitted({ titleColor: "#BCF86F" })).not.toContain("--cms-hero-title-size");
    expect(emitted({ titleColor: "#BCF86F" })).not.toContain("--cms-hero-arrow");
    expect(emitted({ arrows: "dark" })).not.toContain("--cms-hero");
    expect(emitted({ arrows: "dark" })).not.toContain("carousel");
  });

  it.each([
    ["md", "2.5rem"],
    ["lg", "3.25rem"],
    ["lg2", "3.5rem"],
    ["xl", "4rem"],
  ])("titleSize %s is %s", (titleSize, size) => {
    expect(emitted({ titleSize })).toContain(`--cms-hero-title-size:${size}`);
  });

  it.each([
    ["md", "2.5rem"],
    ["lg", "3.25rem"],
    ["lg2", "3.5rem"],
    ["xl", "4rem"],
  ])("titleSizeMobile %s emits only a max-width:768px override", (titleSizeMobile, size) => {
    const style = emitted({ titleSizeMobile });
    expect(style).toContain(
      `@media (max-width:768px){[aria-roledescription="carousel"] h1{font-size:${size}!important}}`,
    );
    expect(style).not.toContain("--cms-hero-title-size");
  });

  it("titleSizeMobile preserves the desktop titleSize", () => {
    const style = emitted({ titleSize: "lg2", titleSizeMobile: "md" });
    expect(style).toContain("--cms-hero-title-size:3.5rem");
    expect(style).toContain(
      '[aria-roledescription="carousel"] h1{font-size:var(--cms-hero-title-size)!important}@media (max-width:768px){[aria-roledescription="carousel"] h1{font-size:2.5rem!important}}',
    );
  });

  it("light arrows emit the light circle and the dark chevron", () => {
    const style = emitted({ arrows: "light" });
    expect(style).toContain("--cms-hero-arrow-bg:#e5e7eb");
    expect(style).toContain("--cms-hero-arrow-color:#111827");
  });

  it("a lime title at 4rem with light arrows", () => {
    const style = emitted({ titleColor: "#BCF86F", titleSize: "xl", arrows: "light" });
    expect(style).toContain("--cms-hero-title-color:#BCF86F;--cms-hero-title-size:4rem;--cms-hero-arrow-bg:#e5e7eb");
  });

  it("refuses an unknown key, a size or style outside the closed lists and a colour that is not a plain value", () => {
    for (const hero of [
      { unknown: 1 },
      { titleSize: "2xl" },
      { titleSizeMobile: "2xl" },
      { titleSize: "3xl" },
      { arrows: "red" },
      { titleColor: "red;} body{display:none" },
      { titleColor: "url(https://example.com/x)" },
    ]) {
      expect(ThemeSchema.safeParse({ hero }).success, JSON.stringify(hero)).toBe(false);
    }
    expect(
      ThemeSchema.safeParse({ hero: { titleColor: "rgb(188 248 111)", titleSize: "xl", arrows: "light" } }).success,
    ).toBe(true);
  });
});
