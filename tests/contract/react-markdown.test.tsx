// @vitest-environment jsdom
/**
 * Contract tests for CmsMarkdown — renders Markdown with react-markdown defaults.
 *
 * Verifies:
 * - react-markdown defaults used (no raw HTML)
 * - Loading/error/empty state conventions
 * - No custom processing subsystem
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { render } from "@testing-library/react";
import { CmsMarkdown } from "../../src/react/index.js";

describe("CmsMarkdown", () => {
  it("renders markdown content using react-markdown", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: "# Hello World" }),
    );

    const wrapper = container.querySelector("[data-cms-markdown]");
    expect(wrapper).not.toBeNull();
    // react-markdown should render an h1
    expect(wrapper!.querySelector("h1")).not.toBeNull();
    expect(wrapper!.querySelector("h1")!.textContent).toBe("Hello World");
  });

  it("renders paragraphs and inline formatting", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: "This is **bold** and *italic*." }),
    );

    const wrapper = container.querySelector("[data-cms-markdown]");
    expect(wrapper).not.toBeNull();
    expect(wrapper!.querySelector("strong")!.textContent).toBe("bold");
    expect(wrapper!.querySelector("em")!.textContent).toBe("italic");
  });

  it("does not render raw HTML (no rehype-raw)", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: '<div class="injected">XSS</div>' }),
    );

    const wrapper = container.querySelector("[data-cms-markdown]");
    expect(wrapper).not.toBeNull();
    // Raw HTML should NOT be rendered as an element
    expect(wrapper!.querySelector(".injected")).toBeNull();
  });

  it("shows loading state when loading=true", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: null, loading: true }),
    );

    const wrapper = container.querySelector("[data-cms-markdown]");
    expect(wrapper).not.toBeNull();
    expect(wrapper!.getAttribute("data-loading")).toBe("true");
    expect(wrapper!.getAttribute("aria-busy")).toBe("true");
    expect(wrapper!.textContent).toContain("Loading");
  });

  it("shows error state when error is provided", () => {
    const { container } = render(
      createElement(CmsMarkdown, {
        content: null,
        error: new Error("Network failed"),
      }),
    );

    const wrapper = container.querySelector("[data-cms-markdown]");
    expect(wrapper).not.toBeNull();
    expect(wrapper!.getAttribute("data-error")).toBe("true");
    expect(wrapper!.getAttribute("role")).toBe("alert");
    expect(wrapper!.textContent).toContain("Network failed");
  });

  it("renders null for null content (empty state)", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: null }),
    );

    expect(container.innerHTML).toBe("");
  });

  it("renders null for empty string content", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: "" }),
    );

    expect(container.innerHTML).toBe("");
  });

  it("applies className to the container", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: "# Test", className: "my-class" }),
    );

    const wrapper = container.querySelector("[data-cms-markdown]");
    expect(wrapper).not.toBeNull();
    expect(wrapper!.classList.contains("my-class")).toBe(true);
  });

  it("renders lists properly", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: "- Item 1\n- Item 2\n- Item 3" }),
    );

    const wrapper = container.querySelector("[data-cms-markdown]");
    expect(wrapper).not.toBeNull();
    expect(wrapper!.querySelectorAll("li")).toHaveLength(3);
  });

  it("renders links", () => {
    const { container } = render(
      createElement(CmsMarkdown, { content: "[Click me](https://example.com)" }),
    );

    const wrapper = container.querySelector("[data-cms-markdown]");
    const link = wrapper!.querySelector("a");
    expect(link).not.toBeNull();
    expect(link!.getAttribute("href")).toBe("https://example.com");
    expect(link!.textContent).toBe("Click me");
  });
});
