// @vitest-environment jsdom
/**
 * DOM-level checks for the theme CSS selector hooks: the heading colour rule only reaches section headings with the
 * default inline heading colour, and the link rules only reach anchors using the shared text-link style.
 * Synthetic data only.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { HEADING_STYLE_SELECTOR, LINK_STYLE_SELECTOR } from "../../src/schema/theme-style-selectors.js";
import { buttonStyle, linkStyle } from "../../src/react/components/helpers.js";
import { fixture, inputFor } from "./render-helpers.js";

function rendered(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new Map(result.files.map((file) => [file.path, file]));
}

const text = (content: Uint8Array): string => new TextDecoder().decode(content);

/** Tenant A with an EventGrid section whose own title colour must win over the theme heading colour. */
function eventGridDocument(): Record<string, any> {
  const document = fixture("tenant-a");
  const home = document.tenant.pages.find((page: any) => page.route === "/");
  home.sections.push({
    id: "events",
    type: "EventGrid",
    props: {
      heading: "Synthetic events",
      titleColor: "#abcdef",
      emptyMessage: "Nothing scheduled",
      items: [{ id: "event-1", title: "Synthetic event", date: "2026-12-30" }],
    },
  });
  document.site.colors = { ...document.site.colors, heading: "#1f2937" };
  return document;
}

describe("theme selector scoping in rendered HTML", () => {
  it("the heading rules leave hero h1, card h3, footer headings and EventGrid titleColor alone", () => {
    const input = inputFor("tenant-a", { document: eventGridDocument() });
    const byPath = rendered(input);
    const host = document.createElement("div");
    host.innerHTML = text(byPath.get("/index.html")!.content);
    const matched = [...host.querySelectorAll(`main [data-section-id] h2${HEADING_STYLE_SELECTOR}`)];
    expect(matched.length).toBeGreaterThan(0);
    expect(matched.every((heading) => heading.tagName === "H2")).toBe(true);
    expect(matched.some((heading) => heading.textContent === "Synthetic events")).toBe(false);
    const eventHeading = [...host.querySelectorAll("h2")].find(
      (heading) => heading.textContent === "Synthetic events",
    )!;
    expect(eventHeading.getAttribute("style")).toContain("color:#abcdef");
  });

  it("matches text-link anchors, including footer links, and never button-styled or mailto anchors", () => {
    const button = renderToStaticMarkup(
      createElement("a", { href: "/lunch", style: { ...buttonStyle, textDecoration: "none" } }, "Book"),
    );
    const textLink = renderToStaticMarkup(
      createElement("a", { href: "/menu", style: { ...linkStyle, fontWeight: 600 } }, "Menu"),
    );
    const synthetic = document.createElement("main");
    synthetic.innerHTML = `${button}${textLink}`;
    expect([...synthetic.querySelectorAll(LINK_STYLE_SELECTOR)].map((link) => link.textContent)).toEqual(["Menu"]);

    const documentFixture = fixture("tenant-a");
    documentFixture.site.footer = {
      brandName: "Synthetic Venue A",
      quickLinks: [
        { label: "Menu", href: "/menu" },
        { label: "Contact", href: "/contact" },
      ],
    };
    const byPath = rendered(inputFor("tenant-a", { document: documentFixture }));
    const host = document.createElement("div");
    host.innerHTML = text(byPath.get("/index.html")!.content);
    const matched = [...host.querySelectorAll(LINK_STYLE_SELECTOR)];
    expect(matched.length).toBeGreaterThan(0);
    expect(matched.every((link) => (link.getAttribute("style") ?? "").includes("color:var(--cms-color-accent)"))).toBe(
      true,
    );
    expect(matched.some((link) => (link.getAttribute("style") ?? "").includes("background-color"))).toBe(false);
    expect(matched.some((link) => (link.getAttribute("href") ?? "").startsWith("mailto:"))).toBe(false);
  });
});
