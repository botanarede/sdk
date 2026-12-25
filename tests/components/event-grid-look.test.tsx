/**
 * EventGrid look options: section and card title colours, an italic card title, a full-width uppercase ticket button
 * and the "more" link drawn as a button. Without them the markup is exactly what it was. Synthetic data.
 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EventGrid } from "../../src/react/components/index.js";
import { EventGridContract } from "../../src/registry/v1-contracts.js";

const base = { sectionId: "s1", dispatch: async () => ({ ok: true }) as never };
const items = [{ id: "e1", title: "First", date: "2026-10-03", link: "https://tickets.example/e1" }];
const moreLink = { label: "See all", href: "/agenda" };
const html = (extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(EventGrid, { ...base, heading: "Upcoming", items, ticketLabel: "Tickets", moreLink, ...extra }),
  );

describe("EventGrid look options", () => {
  it("renders the same bytes when the options are absent, false or the defaults", () => {
    const plain = html();
    expect(html({ cardTitleItalic: false, ticketButton: "inline", moreLinkVariant: "link" })).toBe(plain);
    expect(plain).toContain(
      '<h3 style="font-weight:600;font-size:1rem;margin-bottom:0.5rem"><a href="https://tickets.example/e1" style="color:var(--cms-color-text);text-decoration:none">',
    );
    expect(plain).toContain(
      'style="display:inline-block;margin-top:0.75rem;padding:0.5rem 1rem;background:var(--cms-color-accent);color:var(--cms-color-accent-contrast);border-radius:4px;text-decoration:none;font-size:0.875rem"',
    );
    expect(plain).toContain('<a href="/agenda" style="color:var(--cms-color-accent);font-weight:600">See all</a>');
    expect(plain).not.toMatch(/font-style|text-transform|display:block/);
    expect(plain).toContain(
      '<h2 style="font-size:1.5rem;font-weight:700;margin-bottom:1.5rem;color:var(--cms-color-text)">',
    );
  });

  it("colours the section title and the card titles separately", () => {
    const markup = html({ titleColor: "#112233", cardTitleColor: "rgb(1, 2, 3)" });
    expect(markup).toMatch(/<h2 style="[^"]*color:#112233"/);
    expect(markup).toMatch(/<h3 style="[^"]*color:rgb\(1, 2, 3\)"><a [^>]*style="color:rgb\(1, 2, 3\);/);
    expect(markup.match(/#112233/g)).toHaveLength(1);
  });

  it("sets an italic card title only when asked", () => {
    expect(html({ cardTitleItalic: true })).toMatch(/<h3 style="[^"]*font-style:italic"/);
  });

  it("draws the ticket button full width and uppercase", () => {
    const markup = html({ ticketButton: "block" });
    expect(markup).toMatch(
      /data-ticket-link="e1"[^>]*style="[^"]*display:block[^"]*text-align:center;text-transform:uppercase"/,
    );
    expect(markup).not.toContain("display:inline-block;margin-top");
  });

  it("draws the more link as a button in both positions", () => {
    for (const moreLinkPosition of ["heading", "bottom"]) {
      const markup = html({ moreLinkVariant: "button", moreLinkPosition });
      expect(markup).toMatch(
        /<a href="\/agenda"[^>]*style="display:inline-block;[^"]*background-color:var\(--cms-color-accent\);color:var\(--cms-color-accent-contrast\)[^"]*"[^>]*>See all<\/a>/,
      );
    }
  });

  it("ignores a colour that is not a plain CSS value when rendered without validation", () => {
    const unsafe = html({ titleColor: "red;background:url(x)", cardTitleColor: "" });
    expect(unsafe).toBe(html());
    expect(html({ titleColor: "red\\", cardTitleColor: 'a"b' })).toBe(html());
  });

  it("accepts the options in the contract and refuses unknown variants and unsafe colours", () => {
    const parse = (extra: Record<string, unknown>) => EventGridContract.configSchema.safeParse(extra).success;
    expect(
      parse({
        titleColor: "#abc",
        cardTitleColor: "var(--cms-color-accent)",
        cardTitleItalic: true,
        ticketButton: "block",
        moreLinkVariant: "button",
      }),
    ).toBe(true);
    expect(parse({ moreLinkVariant: "pill" })).toBe(false);
    expect(parse({ ticketButton: "wide" })).toBe(false);
    expect(parse({ titleColor: "red; background:url(x)" })).toBe(false);
    expect(parse({ cardTitleColor: "url(x)" })).toBe(false);
  });
});
