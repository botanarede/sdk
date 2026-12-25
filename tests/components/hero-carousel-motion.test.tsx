// @vitest-environment jsdom
/**
 * HeroCarousel motion: the server output has no pause button and an absent `transition` keeps the original markup;
 * after hydration the pause and play button appears (first in focus order, labelled, pressed state); autoplay waits
 * on hover and focus; each `transition` value renders its style; a view transition wraps the change where the
 * browser has one; reduced motion means no autoplay, no button and an instant change. Synthetic data only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeroCarousel } from "../../src/react/components/hero-carousel.js";
import type { CmsComponentProps } from "../../src/react/components/helpers.js";
import { HeroCarouselContract } from "../../src/registry/v1-contracts.js";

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

beforeEach(() => {
  mockMatchMedia(false);
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
});

const slides = [
  { desktopImage: "/fixtures/wide.svg", alt: "One" },
  { desktopImage: "/fixtures/tall.svg", alt: "Two" },
  { desktopImage: "/fixtures/wide.svg", alt: "Three" },
];

const propsOf = (extra: Record<string, unknown> = {}): CmsComponentProps =>
  ({ sectionId: "hero", dispatch: vi.fn(), slides, interval: 1000, ...extra }) as CmsComponentProps;

const mount = (extra: Record<string, unknown> = {}) => render(createElement(HeroCarousel, propsOf(extra)));
const slideLabel = () => screen.getAllByRole("group").find((node) => node.getAttribute("aria-hidden") !== "true")!;
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("server output", () => {
  it("has no pause button, and an absent transition is the same markup as before", () => {
    const html = renderToStaticMarkup(createElement(HeroCarousel, propsOf()));
    expect(html).not.toContain("Pause slides");
    expect(html).not.toContain('<button type="button"');
    expect(html).toContain("transition:opacity 0.5s ease-in-out;opacity:1");
    expect(renderToStaticMarkup(createElement(HeroCarousel, propsOf({ transition: undefined })))).toBe(html);
  });

  it("none swaps instantly; fade stacks the slides on the motion tokens; slide moves a track with translateX", () => {
    const none = renderToStaticMarkup(createElement(HeroCarousel, propsOf({ transition: "none" })));
    expect(none).toContain("transition:none;opacity:1");
    const fade = renderToStaticMarkup(createElement(HeroCarousel, propsOf({ transition: "fade" })));
    expect(fade).toContain(
      "transition:opacity var(--cms-motion-duration-slow, 500ms) var(--cms-motion-ease-standard, ease-in-out)",
    );
    expect(fade.match(/aria-roledescription="slide"/g)).toHaveLength(3);
    expect(fade).toContain("opacity:0");
    const slide = renderToStaticMarkup(createElement(HeroCarousel, propsOf({ transition: "slide" })));
    expect(slide).toContain("transform:translateX(0%)");
    expect(slide).toContain(
      "transition:transform var(--cms-motion-duration-slow, 500ms) var(--cms-motion-ease-standard, ease-in-out)",
    );
    expect(slide.match(/aria-roledescription="slide"/g)).toHaveLength(3);
    expect(slide).not.toContain("Pause slides");
  });
});

describe("contract", () => {
  it("accepts the new optional props and rejects an unknown transition", () => {
    const schema = HeroCarouselContract.configSchema;
    expect(schema.safeParse({ transition: "slide", pauseLabel: "Stop", playLabel: "Go" }).success).toBe(true);
    expect(schema.safeParse({ transition: "wipe" }).success).toBe(false);
    expect(schema.safeParse({}).success).toBe(true);
  });
});

describe("pause and play button", () => {
  it("appears after mount, first in focus order, with the default labels and aria-pressed", () => {
    const { container } = mount();
    const button = screen.getByRole("button", { name: "Pause slides" });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector("section")!.firstElementChild).toBe(button);
    fireEvent.click(button);
    const play = screen.getByRole("button", { name: "Play slides" });
    expect(play.getAttribute("aria-pressed")).toBe("true");
  });

  it("uses the custom labels", () => {
    mount({ pauseLabel: "Stop", playLabel: "Go" });
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.getByRole("button", { name: "Go" })).toBeTruthy();
  });

  it("is absent without autoplay, with a single slide and under reduced motion", () => {
    mount({ autoplay: false });
    expect(screen.queryByRole("button", { name: /slides$/ })).toBeNull();
    cleanup();
    mount({ slides: [slides[0]] });
    expect(screen.queryByRole("button", { name: /slides$/ })).toBeNull();
    cleanup();
    mockMatchMedia(true);
    mount();
    expect(screen.queryByRole("button", { name: /slides$/ })).toBeNull();
  });
});

describe("autoplay", () => {
  it("advances on the interval, stops on pause and goes on after play", () => {
    mount();
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 1 of 3");
    advance(1000);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 2 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Pause slides" }));
    advance(5000);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 2 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Play slides" }));
    advance(1000);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 3 of 3");
  });

  it("waits while the pointer is over the carousel or focus is inside, then goes on", () => {
    const { container } = mount();
    const section = container.querySelector("section")!;
    fireEvent.mouseEnter(section);
    advance(5000);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 1 of 3");
    fireEvent.mouseLeave(section);
    advance(1000);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 2 of 3");
    fireEvent.focus(section);
    advance(5000);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 2 of 3");
    fireEvent.blur(section);
    advance(1000);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 3 of 3");
  });

  it("does not run under reduced motion", () => {
    mockMatchMedia(true);
    mount();
    advance(5000);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 1 of 3");
  });

  it("a manual change restarts the countdown instead of ending autoplay", () => {
    mount({ arrows: true });
    advance(900);
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 2 of 3");
    advance(900);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 2 of 3");
    advance(100);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 3 of 3");
  });
});

describe("transition", () => {
  const track = (container: HTMLElement) => container.querySelector('[style*="translateX"]') as HTMLElement;

  it("slide moves the track and shows one slide as current", () => {
    const { container } = mount({ transition: "slide", arrows: true, autoplay: false });
    expect(track(container).style.transform).toBe("translateX(0%)");
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(track(container).style.transform).toBe("translateX(-100%)");
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 2 of 3");
  });

  it("fade shows the current slide at full opacity and the others at none", () => {
    const { container } = mount({ transition: "fade", arrows: true, autoplay: false });
    const opacities = () =>
      [...container.querySelectorAll('[aria-roledescription="slide"]')].map(
        (node) => (node as HTMLElement).style.opacity,
      );
    expect(opacities()).toEqual(["1", "0", "0"]);
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(opacities()).toEqual(["0", "1", "0"]);
  });

  it("reduced motion makes the change instant", () => {
    mockMatchMedia(true);
    const { container } = mount({ transition: "slide", arrows: true });
    expect(track(container).style.transition).toBe("none");
  });

  it("runs the change inside a view transition where the browser has one, and turns the CSS transition off", async () => {
    const startViewTransition = vi.fn((callback: () => void | Promise<void>) => {
      void callback();
      return { ready: Promise.resolve(), finished: Promise.resolve() };
    });
    (document as unknown as { startViewTransition: unknown }).startViewTransition = startViewTransition;
    (document.documentElement as unknown as { animate: unknown }).animate = vi.fn();
    const { container } = mount({ transition: "slide", arrows: true, autoplay: false });
    expect(track(container).style.transition).toBe("none");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    });
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(slideLabel().getAttribute("aria-label")).toBe("Slide 2 of 3");
  });

  it("none and an absent transition do not use a view transition", () => {
    const startViewTransition = vi.fn();
    (document as unknown as { startViewTransition: unknown }).startViewTransition = startViewTransition;
    mount({ transition: "none", arrows: true, autoplay: false });
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    cleanup();
    mount({ arrows: true, autoplay: false });
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(startViewTransition).not.toHaveBeenCalled();
  });
});
