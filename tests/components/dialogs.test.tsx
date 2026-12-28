// @vitest-environment jsdom
/**
 * The four native <dialog> conversions (menu sheet, SectionDialog, AlbumGrid preview, MenuDisplay fullscreen):
 * the closed server output carries no dialog (so a page without an open dialog keeps its bytes), an open dialog is a
 * native modal named by its label, and closing removes it, restores scroll and returns focus to its trigger.
 * Synthetic data. The real-browser behaviour (top layer, Tab containment, backdrop) is in tests/browser/modals.test.ts.
 */
import { afterEach, describe, expect, it } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AlbumGrid, MenuDisplay, SectionDialog } from "../../src/react/components/index.js";
import { SiteHeader } from "../../src/react/render/site-chrome.js";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const base = { sectionId: "s1", dispatch: async () => ({ ok: true }) as never };
const renderSections = (sections: unknown): ReactNode =>
  createElement(
    "div",
    null,
    (sections as { id: string }[]).map((s) => createElement("p", { key: s.id }, s.id)),
  );
const header = () =>
  createElement(SiteHeader, {
    title: "Site",
    nav: [{ label: "Home", href: "/" }],
    menuLinks: [{ label: "Contact", href: "/contact" }],
    menuLabel: "Menu",
    closeLabel: "Close menu",
  });
const albums = [{ id: "a", name: "Album One", order: 1, cover: "/a.png" }];
const pages = [{ front: "/front.png", label: "Menu" }];

const components: readonly [string, () => ReturnType<typeof createElement>, string][] = [
  ["site header", header, "Menu"],
  [
    "SectionDialog",
    () =>
      createElement(SectionDialog, {
        ...base,
        triggerLabel: "Book",
        title: "Booking",
        sections: [{ id: "x" }],
        renderSections,
      }),
    "Book",
  ],
  ["AlbumGrid", () => createElement(AlbumGrid, { ...base, items: albums, previewLabel: "Preview" }), "Preview"],
  ["MenuDisplay", () => createElement(MenuDisplay, { ...base, pages, fullscreenLabel: "Fullscreen" }), "Fullscreen"],
];

describe("menu sheet with several locales", () => {
  it("lists the language links after the menu, the current one marked", () => {
    render(
      createElement(SiteHeader, {
        title: "Site",
        nav: [{ label: "Home", href: "/" }],
        menuLinks: [],
        menuLabel: "Menu",
        closeLabel: "Close menu",
        languages: [
          { code: "en", label: "English", href: "/", current: true },
          { code: "de", label: "Deutsch", href: "/de" },
        ],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const links = [...document.querySelectorAll("dialog.site-sheet nav.site-languages a")];
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["English", "/"],
      ["Deutsch", "/de"],
    ]);
    expect(links.map((link) => link.getAttribute("aria-current"))).toEqual(["true", null]);
    expect(document.querySelector("dialog.site-sheet")!.lastElementChild!.className).toBe("site-languages");
  });
});

describe("closed server output", () => {
  it.each(components)("%s renders no <dialog> and no dialog content", (_name, make) => {
    const html = renderToStaticMarkup(make());
    expect(html).not.toContain("<dialog");
    expect(html).not.toContain("site-sheet");
  });

  it("SectionDialog's closed output has neither its title nor its nested sections", () => {
    const html = renderToStaticMarkup(components[1]![1]());
    expect(html).not.toContain("Booking");
    expect(html).not.toContain("<h2");
  });

  it("the menu button still announces a dialog and is collapsed", () => {
    const html = renderToStaticMarkup(header());
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
  });
});

describe("open dialogs", () => {
  it.each(components)("%s opens a native dialog with an accessible name and locks scroll", (_name, make, trigger) => {
    render(make());
    expect(document.querySelector("dialog")).toBeNull();
    fireEvent.click(screen.getByText(trigger));
    const dialog = screen.getByRole("dialog");
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.getAttribute("aria-label") ?? dialog.getAttribute("aria-labelledby")).toBeTruthy();
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe("hidden");
  });

  it.each(components)(
    "%s closes by the native close event, unlocks scroll and returns focus to the trigger",
    (_name, make, trigger) => {
      render(make());
      const button = screen.getByText(trigger);
      button.focus();
      fireEvent.click(button);
      const dialog = screen.getByRole("dialog");
      // Escape is native to <dialog> (cancel, then close); jsdom does not implement it, so dispatch what the browser fires.
      act(() => {
        dialog.dispatchEvent(new Event("cancel"));
        dialog.dispatchEvent(new Event("close"));
      });
      expect(document.querySelector("dialog")).toBeNull();
      expect(document.documentElement.style.overflow).toBe("");
      expect(document.body.style.overflow).toBe("");
      expect(document.activeElement).toBe(button);
    },
  );

  it("a click on the dialog element itself (its backdrop) closes it; a click inside does not", () => {
    render(components[3]![1]());
    fireEvent.click(screen.getByText("Fullscreen"));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(dialog.querySelector("img")!);
    expect(screen.queryByRole("dialog")).not.toBeNull();
    fireEvent.click(dialog);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the menu sheet lists the nav and menu links and its close button closes it", () => {
    render(header());
    fireEvent.click(screen.getByText("Menu"));
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    const links = [...dialog.querySelectorAll("a")].map((a) => a.textContent);
    expect(links).toEqual(["Home", "Contact"]);
    fireEvent.click(screen.getByLabelText("Close menu"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("unmounting an open dialog releases the scroll lock", () => {
    const { unmount } = render(components[3]![1]());
    fireEvent.click(screen.getByText("Fullscreen"));
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("");
  });
});
