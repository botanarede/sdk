/**
 * The href scheme allowlist (F-005): `http`, `https`, `mailto`, `tel`, relative and `#` targets pass unchanged;
 * `javascript:`, `data:`, `vbscript:` and any other scheme never reach an anchor, in every component and chrome sink.
 * Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AlbumGrid,
  CtaBanner,
  EventGrid,
  FloatingContact,
  HeroCarousel,
  LunchSection,
  SiteFooter,
  TextMedia,
} from "../../src/react/components/index.js";
import { isSafeHref, safeHref } from "../../src/core/safe-href.js";
import { SiteHeader } from "../../src/react/render/site-chrome.js";

const base = { sectionId: "s1", dispatch: async () => ({ ok: true }) as never };
const SAFE = [
  "https://example.test/a?b=c#d",
  "http://example.test",
  "mailto:someone@example.test",
  "tel:+10000000",
  "/agenda",
  "agenda/page",
  "./a",
  "../a",
  "?q=1",
  "#section",
  "//example.test/x",
  "",
];
const UNSAFE = [
  "javascript:alert(1)",
  "JavaScript:alert(1)",
  " javascript:alert(1)",
  "java\tscript:alert(1)",
  "java\nscript:alert(1)",
  "\u0001javascript:alert(1)",
  "data:text/html;base64,PHNjcmlwdD4=",
  "vbscript:msgbox(1)",
  "file:///etc/hosts",
  "blob:https://example.test/id",
];

describe("safeHref", () => {
  it.each(SAFE)("keeps %j unchanged", (value) => {
    expect(isSafeHref(value)).toBe(true);
    expect(safeHref(value)).toBe(value);
  });
  it.each(UNSAFE)("refuses %j", (value) => {
    expect(isSafeHref(value)).toBe(false);
    expect(safeHref(value)).toBeUndefined();
  });
  it("refuses a value that is not a string", () => {
    expect(safeHref(undefined)).toBeUndefined();
    expect(safeHref(5)).toBeUndefined();
  });
});

const render = (element: ReactElement) => renderToStaticMarkup(element);
const items = [{ id: "e1", title: "First", date: "2026-10-03" }];

/** One markup per sink for a given target: every place a document-supplied href lands. */
const SINKS: Record<string, (target: string) => string> = {
  "EventGrid more link (heading)": (t) =>
    render(createElement(EventGrid, { ...base, heading: "H", items, moreLink: { label: "More", href: t } })),
  "EventGrid more link (bottom)": (t) =>
    render(
      createElement(EventGrid, {
        ...base,
        items,
        moreLink: { label: "More", href: t },
        moreLinkPosition: "bottom",
      }),
    ),
  "EventGrid card title and ticket": (t) =>
    render(createElement(EventGrid, { ...base, items: [{ ...items[0], link: t }], ticketLabel: "Tickets" })),
  "HeroCarousel cta": (t) =>
    render(
      createElement(HeroCarousel, {
        ...base,
        slides: [{ desktopImage: "/a.svg", alt: "A" }],
        overlay: { title: "T", ctaLabel: "Go", ctaHref: t },
      }),
    ),
  "HeroCarousel actions": (t) =>
    render(
      createElement(HeroCarousel, {
        ...base,
        slides: [{ desktopImage: "/a.svg", alt: "A" }],
        overlay: { title: "T", actions: [{ label: "Go", href: t }] },
      }),
    ),
  CtaBanner: (t) => render(createElement(CtaBanner, { ...base, title: "T", ctaLabel: "Go", ctaHref: t })),
  LunchSection: (t) =>
    render(createElement(LunchSection, { ...base, previewImage: "/a.png", links: [{ label: "Go", href: t }] })),
  TextMedia: (t) => render(createElement(TextMedia, { ...base, links: [{ label: "Go", href: t }] })),
  FloatingContact: (t) => render(createElement(FloatingContact, { ...base, href: t, label: "Call" })),
  AlbumGrid: (t) => render(createElement(AlbumGrid, { ...base, items: [{ id: "a", name: "Album", link: t }] })),
  "SiteFooter quick link": (t) =>
    render(createElement(SiteFooter, { ...base, quickLinks: [{ label: "Go", href: t }] })),
  "SiteFooter social": (t) => render(createElement(SiteFooter, { ...base, social: [{ platform: "Site", url: t }] })),
  "SiteFooter map link": (t) =>
    render(
      createElement(SiteFooter, {
        ...base,
        location: { mapImage: "/map.png", mapLink: t, mapLinkLabel: "Map" },
      }),
    ),
  "SiteFooter restricted link": (t) =>
    render(createElement(SiteFooter, { ...base, brandName: "Brand", restrictedLink: { label: "Staff", href: t } })),
  "SiteHeader nav and menu": (t) =>
    render(
      createElement(SiteHeader, {
        title: "Site",
        nav: [{ label: "Go", href: t }],
        menuLinks: [{ label: "Go", href: t }],
        menuLabel: "Menu",
        closeLabel: "Close",
      }),
    ),
};

describe.each(Object.entries(SINKS))("%s", (_name, sink) => {
  it.each(UNSAFE)("never renders %j as a link target", (target) => {
    const markup = sink(target);
    expect(markup).not.toMatch(/(?:javascript|vbscript|data|file|blob):/i);
    expect(markup).not.toMatch(/java\s*script/i);
  });

  it("keeps a safe target byte for byte", () => {
    for (const target of SAFE.filter((value) => value !== "")) {
      const markup = sink(target);
      // The attribute is escaped by React, so compare the escaped form.
      const escaped = target.replace(/&/g, "&amp;");
      expect(markup).toContain(`href="${escaped}"`);
    }
  });
});
