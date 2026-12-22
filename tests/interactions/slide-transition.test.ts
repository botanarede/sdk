// @vitest-environment jsdom
/**
 * The slide transition port: the CSS adapter only runs the update; the view transition adapter wraps it in
 * `startViewTransition`, names the slide area for the duration, and animates the old and new images with the
 * motion tokens (or the carousel's original duration when the page defines none). jsdom has neither
 * `startViewTransition` nor `Element.animate`, so both are fakes.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SLIDE_VIEW_TRANSITION_NAME,
  createViewTransitionAdapter,
  cssTransitionAdapter,
  selectSlideTransition,
  viewTransitionAdapter,
} from "../../src/interactions/index.js";

afterEach(() => {
  document.documentElement.style.cssText = "";
  document.body.innerHTML = "";
});

function fixture() {
  const area = document.createElement("section");
  const target = document.createElement("div");
  const layer = document.createElement("div");
  area.append(target, layer);
  document.body.append(area);
  const animate = vi.fn();
  (document.documentElement as unknown as { animate: unknown }).animate = animate;
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => (finish = resolve));
  const update = vi.fn();
  const startViewTransition = vi.fn((callback: () => void | Promise<void>) => {
    void callback();
    return { ready: Promise.resolve(), finished };
  });
  return { target, layer, animate, finish, update, host: { startViewTransition }, startViewTransition };
}

describe("cssTransitionAdapter", () => {
  it("runs the update and nothing else", () => {
    const { target, update } = fixture();
    cssTransitionAdapter.run(update, { kind: "fade", target, direction: 1 });
    expect(update).toHaveBeenCalledTimes(1);
    expect(cssTransitionAdapter.drives).toBe("css");
  });
});

describe("selectSlideTransition", () => {
  it("picks the view transition adapter only where the API exists", () => {
    expect(selectSlideTransition({})).toBe(cssTransitionAdapter);
    expect(
      selectSlideTransition({ startViewTransition: () => ({ ready: Promise.resolve(), finished: Promise.resolve() }) }),
    ).toBe(viewTransitionAdapter);
  });
});

describe("createViewTransitionAdapter", () => {
  it("falls back to a plain update when the API is missing", () => {
    const { target, update } = fixture();
    createViewTransitionAdapter({}).run(update, { kind: "slide", target, direction: 1 });
    expect(update).toHaveBeenCalledTimes(1);
    expect(target.style.getPropertyValue("view-transition-name")).toBe("");
  });

  it("runs the update inside a view transition; names the area and its siblings, and not the root, until it ends", async () => {
    const { target, layer, update, host, startViewTransition, finish } = fixture();
    const name = (element: HTMLElement) => element.style.getPropertyValue("view-transition-name");
    createViewTransitionAdapter(host).run(update, { kind: "fade", target, direction: 1 });
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(name(target)).toBe(SLIDE_VIEW_TRANSITION_NAME);
    expect(name(layer)).toBe(`${SLIDE_VIEW_TRANSITION_NAME}-layer-0`);
    expect(name(document.documentElement)).toBe("none");
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect([name(target), name(layer), name(document.documentElement)]).toEqual(["", "", ""]);
  });

  it("fade animates opacity of the old and new image with the carousel's original timing by default", async () => {
    const { target, animate, update, host } = fixture();
    createViewTransitionAdapter(host).run(update, { kind: "fade", target, direction: 1 });
    await Promise.resolve();
    await Promise.resolve();
    const all = animate.mock.calls as [Keyframe[], KeyframeAnimationOptions][];
    // The snapshot layer itself ignores the pointer for the length of the change.
    expect(all[0]).toEqual([
      [{ pointerEvents: "none" }, { pointerEvents: "none" }],
      expect.objectContaining({ pseudoElement: "::view-transition" }),
    ]);
    const calls = all.slice(1);
    expect(calls.map(([, options]) => options.pseudoElement)).toEqual([
      `::view-transition-old(${SLIDE_VIEW_TRANSITION_NAME})`,
      `::view-transition-new(${SLIDE_VIEW_TRANSITION_NAME})`,
    ]);
    expect(calls[0]?.[1]).toMatchObject({ duration: 500, easing: "ease-in-out" });
    expect(calls[0]?.[0]).toEqual([{ opacity: 1 }, { opacity: 0 }]);
  });

  it("slide moves the images in the given direction, clipped to the area, and reads the motion tokens", async () => {
    const { target, animate, update, host } = fixture();
    document.documentElement.style.setProperty("--cms-motion-duration-slow", "320ms");
    document.documentElement.style.setProperty("--cms-motion-ease-standard", "cubic-bezier(0.2,0,0,1)");
    createViewTransitionAdapter(host).run(update, { kind: "slide", target, direction: -1 });
    await Promise.resolve();
    await Promise.resolve();
    const all = animate.mock.calls as [Keyframe[], KeyframeAnimationOptions][];
    // The snapshot layer itself ignores the pointer for the length of the change.
    expect(all[0]).toEqual([
      [{ pointerEvents: "none" }, { pointerEvents: "none" }],
      expect.objectContaining({ pseudoElement: "::view-transition" }),
    ]);
    const calls = all.slice(1);
    expect(calls.map(([, options]) => options.pseudoElement)).toEqual([
      `::view-transition-group(${SLIDE_VIEW_TRANSITION_NAME})`,
      `::view-transition-old(${SLIDE_VIEW_TRANSITION_NAME})`,
      `::view-transition-new(${SLIDE_VIEW_TRANSITION_NAME})`,
    ]);
    expect(calls[1]?.[0]?.[1]).toMatchObject({ transform: "translateX(100%)", opacity: 1 });
    expect(calls[2]?.[0]?.[0]).toMatchObject({ transform: "translateX(-100%)", opacity: 1 });
    expect(calls[1]?.[1]).toMatchObject({ duration: 320, easing: "cubic-bezier(0.2,0,0,1)" });
  });
});
