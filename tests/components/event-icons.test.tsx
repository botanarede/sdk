/**
 * The internal icon set and the decorative icons of EventGrid: each icon is a 24x24 stroke `svg` hidden from
 * assistive technology, and EventGrid adds one icon span before the date, the time and the location without changing
 * their text. Synthetic data.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EventGrid } from "../../src/react/components/index.js";
import { icon, type IconName } from "../../src/react/components/icons.js";

const NAMES: IconName[] = ["calendar", "clock", "map-pin", "utensils", "wine"];
const base = { sectionId: "s1", dispatch: async () => ({ ok: true }) as never };

describe("icon set", () => {
  it.each(NAMES)("%s renders a decorative 24x24 stroke svg with at least one shape", (name) => {
    const html = renderToStaticMarkup(icon(name));
    expect(html).toMatch(/^<svg /);
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toMatch(/<(path|rect|circle) /);
  });
});

describe("EventGrid icons", () => {
  const item = { id: "e1", title: "First", date: "2026-10-03", time: "20:00", location: "Main hall" };
  const html = (items: unknown[]) => renderToStaticMarkup(createElement(EventGrid, { ...base, items }));
  const spans = (markup: string) => markup.match(/<span aria-hidden="true"[^>]*><svg /g) ?? [];

  it("puts a decorative icon before the date, the time and the location", () => {
    const markup = html([item]);
    expect(spans(markup)).toHaveLength(3);
    expect(markup).toMatch(/<p[^>]*><span aria-hidden="true"[^>]*><svg .*?<\/svg><\/span>2026-10-03 • <span/);
    expect(markup).toMatch(/<\/svg><\/span>20:00<\/p>/);
    expect(markup).toMatch(/<\/svg><\/span>Main hall<\/p>/);
  });

  it("adds no icon for a missing time or location", () => {
    expect(spans(html([{ id: "e2", title: "Second", date: "2026-10-10" }]))).toHaveLength(1);
  });
});
