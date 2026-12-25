// @vitest-environment jsdom
/**
 * Contained hero: the engine emits the box variables and one page rule only for `layout: "contained"`; the carousel
 * component, its inline style, its arrows and dots and the reduced-motion behaviour are unchanged. `full` and an
 * absent hero render today's bytes. Synthetic data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { HeroCarousel } from "../../src/react/components/hero-carousel.js";
import type { CmsComponentProps } from "../../src/react/components/helpers.js";
import { renderRelease } from "../../src/react/render/index.js";
import { ThemeSchema } from "../../src/schema/site-document.js";
import { heroDocument, inputFor } from "../render/render-helpers.js";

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

/** The home page's theme `<style>` content, from `:root` on. */
function emitted(hero?: Record<string, unknown>): string {
  const document = heroDocument();
  if (hero) document.site.theme = { hero };
  const result = renderRelease(inputFor("tenant-a", { document: document as never }));
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  const home = result.files.find((file) => file.path === "/index.html")!;
  return /<style>(:root[^<]*)<\/style>/.exec(new TextDecoder().decode(home.content))![1]!;
}

const BOX_RULE =
  '[aria-roledescription="carousel"]{width:min(var(--cms-hero-width),100% - 2rem)!important;margin:2rem auto!important;border-radius:var(--cms-hero-radius)!important}';

describe("contained layout", () => {
  it("emits the width and radius variables and the one box rule", () => {
    const style = emitted({ layout: "contained", width: 1508, radius: "sm" });
    expect(style).toContain("--cms-hero-width:1508px");
    expect(style).toContain("--cms-hero-radius:0.5rem");
    expect(style).toContain(BOX_RULE);
    expect(style.split(BOX_RULE)).toHaveLength(2);
  });

  it.each([
    ["none", "0"],
    ["sm", "0.5rem"],
    ["md", "1rem"],
  ])("radius %s is %s", (radius, value) => {
    expect(emitted({ layout: "contained", radius })).toContain(`--cms-hero-radius:${value}`);
  });

  it("falls back to a 1200px box and the `sm` radius when the theme sets neither", () => {
    const style = emitted({ layout: "contained" });
    expect(style).toContain("--cms-hero-width:1200px");
    expect(style).toContain("--cms-hero-radius:0.5rem");
  });

  it("keeps 1rem on each side below the box width (the rule is `min(width, 100% - 2rem)`)", () => {
    // 390px viewport: min(1508px, 390px - 2rem) is 358px; 1920px viewport: min(1508px, 1888px) is 1508px.
    const screen = (viewport: number, width: number) => Math.min(width, viewport - 32);
    expect(screen(390, 1508)).toBe(358);
    expect(screen(1920, 1508)).toBe(1508);
    expect(emitted({ layout: "contained", width: 1508 })).toContain("width:min(var(--cms-hero-width),100% - 2rem)");
  });

  it("combines with the title, arrow and size keys without changing their rules", () => {
    const style = emitted({ layout: "contained", titleColor: "#BCF86F", arrows: "light" });
    expect(style).toContain(BOX_RULE);
    expect(style).toContain('[aria-roledescription="carousel"] h1{color:var(--cms-hero-title-color)!important}');
    expect(style).toContain(">button{background:var(--cms-hero-arrow-bg)!important");
  });
});

describe("full layout and absent keys", () => {
  it("emit no width, radius or box rule", () => {
    for (const hero of [
      undefined,
      { layout: "full" },
      { layout: "full", width: 1200, radius: "md" },
      { width: 1200 },
    ]) {
      const style = emitted(hero);
      expect(style, JSON.stringify(hero)).not.toContain("--cms-hero-width");
      expect(style, JSON.stringify(hero)).not.toContain("--cms-hero-radius");
      expect(style, JSON.stringify(hero)).not.toContain("margin:2rem");
    }
  });

  it("render the same release as a theme without a hero, byte for byte", () => {
    const digest = (hero?: Record<string, unknown>) => {
      const document = heroDocument();
      if (hero) document.site.theme = { hero };
      const result = renderRelease(inputFor("tenant-a", { document: document as never }));
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      return result.files.map((file) => [file.path, new TextDecoder().decode(file.content)]);
    };
    expect(digest({ layout: "full" })).toEqual(digest());
    expect(digest({ layout: "full", width: 1000, radius: "md" })).toEqual(digest());
  });
});

describe("the carousel component", () => {
  function carousel(extra: Record<string, unknown> = {}) {
    const props = {
      sectionId: "hero",
      dispatch: vi.fn(),
      slides,
      arrows: true,
      overlay: { title: "Synthetic Place" },
      ...extra,
    } as CmsComponentProps;
    return render(createElement(HeroCarousel, props)).container;
  }

  it("keeps its inline style (full width, clipped) whatever the theme says", () => {
    const style = carousel().querySelector("section")!.getAttribute("style")!;
    expect(style).toContain("width: 100%");
    expect(style).toContain("overflow: hidden");
    expect(style).not.toContain("margin");
    expect(style).not.toContain("border-radius");
    expect(style).not.toContain("--cms-hero");
  });

  it("keeps the arrows, dots and overlay as children of the clipped box, so the box rule contains them", () => {
    const section = carousel().querySelector("section")!;
    const buttons = [...section.querySelectorAll<HTMLElement>(':scope>button[aria-label$="slide"]')];
    expect(buttons).toHaveLength(2);
    expect(section.querySelector(":scope>[role=tablist]")).not.toBeNull();
    expect(section.querySelector(":scope>div h1")!.textContent).toBe("Synthetic Place");
    expect(section.style.position).toBe("relative");
    expect(section.style.overflow).toBe("hidden");
  });

  it("keeps the crossfade and the reduced-motion behaviour", () => {
    expect(carousel().querySelector<HTMLElement>("[role=group]")!.style.transition).toBe("opacity 0.5s ease-in-out");
    cleanup();
    mockMatchMedia(true);
    const container = carousel();
    expect(container.querySelector("section")!.getAttribute("data-reduced-motion")).toBe("true");
    expect(container.querySelector<HTMLElement>("[role=group]")!.style.transition).toBe("none");
  });
});

describe("theme.hero schema", () => {
  it("accepts the layout, a width from 960 to 1600 and a closed radius", () => {
    for (const hero of [
      { layout: "full" },
      { layout: "contained", width: 960, radius: "none" },
      { layout: "contained", width: 1600, radius: "md" },
      { layout: "contained", width: 1508, radius: "sm", titleSize: "lg" },
    ]) {
      expect(ThemeSchema.safeParse({ hero }).success, JSON.stringify(hero)).toBe(true);
    }
  });

  it("refuses a width outside the bounds or not an integer, an unknown layout or radius and a string width", () => {
    for (const hero of [
      { width: 959 },
      { width: 1601 },
      { width: 1200.5 },
      { width: "1200px" },
      { layout: "wide" },
      { radius: "lg" },
      { radius: "8px" },
    ]) {
      expect(ThemeSchema.safeParse({ hero }).success, JSON.stringify(hero)).toBe(false);
    }
  });
});
