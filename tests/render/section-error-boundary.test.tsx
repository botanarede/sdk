// @vitest-environment jsdom
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SectionErrorBoundary } from "../../src/react/section-error-boundary.js";

describe("SectionErrorBoundary", () => {
  it("renders children unchanged on the server (no extra markup)", () => {
    const child = createElement("p", null, "hello");
    const withBoundary = renderToString(
      createElement(SectionErrorBoundary, { sectionId: "s1", componentType: "TextMedia" }, child),
    );
    expect(withBoundary).toBe(renderToString(child));
  });

  it("replaces a throwing section with the placeholder and logs once", async () => {
    const { createRoot } = await import("react-dom/client");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const Throwing = (): never => {
      throw new Error("boom");
    };
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    root.render(
      createElement(
        "main",
        null,
        createElement(
          SectionErrorBoundary,
          { sectionId: "broken", componentType: "Throwing" },
          createElement(Throwing),
        ),
        createElement("p", null, "sibling stays"),
      ),
    );
    await vi.waitFor(() => {
      expect(host.querySelector('[data-section-error="broken"]')).not.toBeNull();
    });
    expect(host.textContent).toContain("sibling stays");
    const named = errorSpy.mock.calls.filter((call) => String(call[0]).includes("CMS_SECTION_ERROR"));
    expect(named).toHaveLength(1);
    expect(String(named[0]?.[0])).toContain("section=broken");
    expect(String(named[0]?.[0])).toContain("component=Throwing");
    root.unmount();
    host.remove();
    errorSpy.mockRestore();
  });
});
