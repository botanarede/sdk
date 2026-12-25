// @vitest-environment jsdom
/**
 * RadarSection cards are real links: the anchor href carries the base path with
 * and without one, works without JavaScript, and dispatch only enhances the
 * click. A failed dispatch warns once and the link navigates itself.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createElement } from "react";
import { RadarSection } from "../../src/react/components/radar-section.js";
import type { CmsComponentProps } from "../../src/react/components/helpers.js";
import type { BehaviorDispatchResult } from "../../src/behaviors/dispatch.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const items = [
  { id: "a1", slug: "sample-article", title: "Sample article", excerpt: "Synthetic excerpt." },
  { id: "a2", title: "Second article" },
];

function renderRadar(overrides: Partial<CmsComponentProps> = {}) {
  const dispatch = vi.fn(async (): Promise<BehaviorDispatchResult> => ({ ok: true, kind: "route-navigate" }));
  const props = { sectionId: "radar", dispatch, items, ...overrides } as CmsComponentProps;
  const view = render(createElement(RadarSection, props));
  return { ...view, dispatch };
}

describe("RadarSection links", () => {
  it("renders an anchor href per card without a base path", () => {
    const { container } = renderRadar();
    const hrefs = [...container.querySelectorAll("a")].map((anchor) => anchor.getAttribute("href"));
    expect(hrefs).toEqual(["/radar/sample-article", "/radar/a2"]);
    expect(container.querySelector("article")?.getAttribute("role")).toBeNull();
  });

  it("prefixes the anchor href with the base path exactly once", () => {
    const { container } = renderRadar({ basePath: "/preview/" });
    const hrefs = [...container.querySelectorAll("a")].map((anchor) => anchor.getAttribute("href"));
    expect(hrefs).toEqual(["/preview/radar/sample-article", "/preview/radar/a2"]);
  });

  it("dispatches route-navigate with the base path on a plain click", () => {
    const { container, dispatch } = renderRadar({ basePath: "/preview/" });
    fireEvent.click(container.querySelector("a")!);
    expect(dispatch).toHaveBeenCalledWith({
      kind: "route-navigate",
      path: "/radar/sample-article",
      basePath: "/preview/",
    });
  });

  it("leaves modified clicks to the plain link", () => {
    const { container, dispatch } = renderRadar();
    fireEvent.click(container.querySelector("a")!, { ctrlKey: true });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("warns once with section, kind and code when dispatch fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const dispatch = vi.fn(async (): Promise<BehaviorDispatchResult> => ({
      ok: false,
      error: { kind: "route-navigate", code: "UNSUPPORTED_KIND", message: "no handler" },
    }));
    const props = { sectionId: "radar", dispatch, items } as unknown as CmsComponentProps;
    const { container } = render(createElement(RadarSection, props));
    fireEvent.click(container.querySelector("a")!);
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
    expect(warn).toHaveBeenCalledWith(
      "[botanarede] behavior dispatch failed section=radar kind=route-navigate code=UNSUPPORTED_KIND",
    );
  });
});
