// @vitest-environment jsdom
/**
 * Tests for the /components entry point — all 15 default CMS components.
 *
 * Tests verify:
 * - All 15 components export and render
 * - Loading, empty, error, and populated states
 * - Accessible semantic HTML (roles, aria attributes)
 * - Keyboard navigation where applicable
 * - HeroCarousel reduced-motion behavior
 * - Responsive grid patterns
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createElement } from "react";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import {
  ContactSection,
  ContactTabs,
  ContactSectionConnected,
  ContactTabsAdvanced,
  EventGrid,
  HeroCarousel,
  LunchSection,
  MarkdownPage,
  MediaGallery,
  MembersGrid,
  MenuDisplay,
  PhotoGallery,
  RadarSection,
  SiteFooter,
  StructuredData,
} from "../../src/components/index.js";
import type { CmsComponentProps } from "../../src/components/index.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

afterEach(() => {
  cleanup();
  // ContactTabs mirrors the active tab in the URL hash; start each test clean.
  window.history.replaceState(null, "", "/");
});

function mockDispatch(): CmsComponentProps["dispatch"] {
  return vi.fn().mockResolvedValue({ ok: true, kind: "toast" });
}

function baseProps(overrides: Partial<CmsComponentProps> = {}): CmsComponentProps {
  return {
    sectionId: "test-section",
    dispatch: mockDispatch(),
    ...overrides,
  };
}

function loadingProps(): CmsComponentProps {
  return baseProps({ __loading: true });
}

function errorProps(message = "Something went wrong"): CmsComponentProps {
  return baseProps({ __error: message });
}

// ---------------------------------------------------------------------------
// AC: Entry point exports all 15 components
// ---------------------------------------------------------------------------

describe("Components Entry Point", () => {
  it("exports exactly 15 named components plus CmsComponentProps type", () => {
    expect(typeof ContactSection).toBe("function");
    expect(typeof ContactTabs).toBe("function");
    expect(typeof ContactSectionConnected).toBe("function");
    expect(typeof ContactTabsAdvanced).toBe("function");
    expect(typeof EventGrid).toBe("function");
    expect(typeof HeroCarousel).toBe("function");
    expect(typeof LunchSection).toBe("function");
    expect(typeof MarkdownPage).toBe("function");
    expect(typeof MediaGallery).toBe("function");
    expect(typeof MembersGrid).toBe("function");
    expect(typeof MenuDisplay).toBe("function");
    expect(typeof PhotoGallery).toBe("function");
    expect(typeof RadarSection).toBe("function");
    expect(typeof SiteFooter).toBe("function");
    expect(typeof StructuredData).toBe("function");
  });
});

// ---------------------------------------------------------------------------
// AC: Components handle loading, empty, error, populated states
// ---------------------------------------------------------------------------

describe("StructuredData", () => {
  it("renders nothing when loading", () => {
    const { container } = render(createElement(StructuredData, loadingProps()));
    expect(container.innerHTML).toBe("");
  });

  it("renders nothing when error", () => {
    const { container } = render(createElement(StructuredData, errorProps()));
    expect(container.innerHTML).toBe("");
  });

  it("renders nothing when empty (no schemaData/type)", () => {
    const { container } = render(createElement(StructuredData, baseProps()));
    expect(container.innerHTML).toBe("");
  });

  it("renders JSON-LD script with schema data", () => {
    const { container } = render(
      createElement(
        StructuredData,
        baseProps({
          type: "LocalBusiness",
          schemaData: { name: "Test Biz" },
        }),
      ),
    );
    const script = container.querySelector("script[type='application/ld+json']");
    expect(script).not.toBeNull();
    const data = JSON.parse(script!.innerHTML);
    expect(data["@context"]).toBe("https://schema.org");
    expect(data["@type"]).toBe("LocalBusiness");
    expect(data.name).toBe("Test Biz");
  });
});

describe("SiteFooter", () => {
  it("renders loading state with aria-busy", () => {
    render(createElement(SiteFooter, loadingProps()));
    const footer = screen.getByRole("contentinfo");
    expect(footer).toBeDefined();
    expect(footer.getAttribute("aria-busy")).toBe("true");
  });

  it("renders error state with alert role", () => {
    render(createElement(SiteFooter, errorProps("Footer error")));
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Footer error");
  });

  it("renders populated footer with brand, links, and copyright", () => {
    render(
      createElement(
        SiteFooter,
        baseProps({
          brandName: "TestBrand",
          tagline: "A cool tagline",
          quickLinks: [{ label: "Home", href: "/" }],
          social: [{ platform: "Twitter", url: "https://twitter.com/test" }],
          copyrightYear: 2026,
        }),
      ),
    );
    expect(screen.getByText("TestBrand")).toBeDefined();
    expect(screen.getByText("A cool tagline")).toBeDefined();
    expect(screen.getByText("Home")).toBeDefined();
    expect(screen.getByText("Twitter")).toBeDefined();
    expect(screen.getByText(/© 2026/)).toBeDefined();
  });

  it("has keyboard-accessible links", () => {
    render(
      createElement(
        SiteFooter,
        baseProps({
          quickLinks: [{ label: "About", href: "/about" }],
        }),
      ),
    );
    const link = screen.getByText("About");
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/about");
  });
});

describe("MarkdownPage", () => {
  it("renders loading state", () => {
    render(createElement(MarkdownPage, loadingProps()));
    expect(screen.getByText("Loading content…")).toBeDefined();
  });

  it("renders error state with alert role", () => {
    render(createElement(MarkdownPage, errorProps("Content failed")));
    expect(screen.getByRole("alert")).toBeDefined();
  });

  it("renders empty state when no content", () => {
    render(createElement(MarkdownPage, baseProps()));
    expect(screen.getByText("No content available.")).toBeDefined();
  });

  it("renders Markdown content through an injected renderer", () => {
    render(
      createElement(
        MarkdownPage,
        baseProps({
          __content: "# Hello World\n\nContent here",
          renderMarkdown: (markdown: string) =>
            markdown
              .split("\n\n")
              .map((block, index) =>
                index === 0
                  ? createElement("h1", { key: index }, block.slice(2))
                  : createElement("p", { key: index }, block),
              ),
        }),
      ),
    );
    expect(screen.getByRole("heading", { name: "Hello World" })).toBeDefined();
    expect(screen.getByText("Content here")).toBeDefined();
  });

  it("never renders raw HTML without a renderer: the content is escaped text", () => {
    const { container } = render(
      createElement(
        MarkdownPage,
        baseProps({
          __content:
            'Safe text <img src="x" onerror="alert(1)"><script>alert(2)</script>\n\n<iframe src="https://example.test"></iframe>',
        }),
      ),
    );
    expect(container.querySelector("img, script, iframe, [onerror]")).toBeNull();
    expect(container.textContent).toContain('Safe text <img src="x"');
  });
});

describe("ContactSection", () => {
  it("renders loading state", () => {
    render(createElement(ContactSection, loadingProps()));
    expect(screen.getByText("Loading contact form…")).toBeDefined();
  });

  it("renders error state", () => {
    render(createElement(ContactSection, errorProps()));
    expect(screen.getByRole("alert")).toBeDefined();
  });

  it("renders empty state when no fields and no contact info", () => {
    render(createElement(ContactSection, baseProps()));
    expect(screen.getByText("No contact information configured.")).toBeDefined();
  });

  it("renders form with fields and labels", () => {
    render(
      createElement(
        ContactSection,
        baseProps({
          heading: "Contact Us",
          fields: [
            { name: "name", label: "Name", type: "text", required: true },
            { name: "email", label: "Email", type: "email" },
            { name: "message", label: "Message", type: "textarea" },
          ],
        }),
      ),
    );
    expect(screen.getByText("Contact Us")).toBeDefined();
    expect(screen.getByLabelText(/Name/)).toBeDefined();
    expect(screen.getByLabelText(/Email/)).toBeDefined();
    expect(screen.getByLabelText(/Message/)).toBeDefined();
  });

  it("renders contact info", () => {
    render(
      createElement(
        ContactSection,
        baseProps({
          email: "test@example.com",
          whatsapp: "+5511999999999",
          location: "São Paulo, Brazil",
        }),
      ),
    );
    expect(screen.getByText("test@example.com")).toBeDefined();
    expect(screen.getByText("São Paulo, Brazil", { exact: false })).toBeDefined();
  });
});

describe("ContactTabs", () => {
  const tabsProps = baseProps({
    tabs: [
      { id: "tab1", label: "Tab 1", content: "Content 1" },
      { id: "tab2", label: "Tab 2", content: "Content 2" },
    ],
  });

  it("renders loading state", () => {
    render(createElement(ContactTabs, loadingProps()));
    expect(screen.getByText("Loading tabs…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(ContactTabs, baseProps()));
    expect(screen.getByText("No tabs configured.")).toBeDefined();
  });

  it("renders tabs with ARIA roles", () => {
    render(createElement(ContactTabs, tabsProps));
    const tablist = screen.getByRole("tablist");
    expect(tablist).toBeDefined();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.length).toBe(2);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(tabs[1].getAttribute("aria-selected")).toBe("false");
  });

  it("switches tabs on click", () => {
    render(createElement(ContactTabs, tabsProps));
    const tab2 = screen.getByText("Tab 2");
    fireEvent.click(tab2);
    expect(tab2.getAttribute("aria-selected")).toBe("true");
  });

  it("supports keyboard navigation with arrow keys", () => {
    render(createElement(ContactTabs, tabsProps));
    const tab1 = screen.getByText("Tab 1");
    fireEvent.keyDown(tab1, { key: "ArrowRight" });
    // After arrow right, tab2 should be selected
    const tab2 = screen.getByText("Tab 2");
    expect(tab2.getAttribute("aria-selected")).toBe("true");
  });
});

describe("EventGrid", () => {
  it("renders loading state", () => {
    render(createElement(EventGrid, loadingProps()));
    expect(screen.getByText("Loading events…")).toBeDefined();
  });

  it("renders empty state with custom message", () => {
    render(createElement(EventGrid, baseProps({ emptyMessage: "No events yet!" })));
    expect(screen.getByText("No events yet!")).toBeDefined();
  });

  it("renders event cards in a grid", () => {
    const { container } = render(
      createElement(
        EventGrid,
        baseProps({
          heading: "Upcoming Events",
          items: [
            { id: "1", title: "Concert", date: "2026-08-01", location: "Venue A" },
            { id: "2", title: "Show", date: "2026-08-15" },
          ],
        }),
      ),
    );
    expect(screen.getByText("Upcoming Events")).toBeDefined();
    expect(screen.getByText("Concert")).toBeDefined();
    expect(screen.getByText("Show")).toBeDefined();
    // Check grid container
    const grid = container.querySelector("[style*='grid']");
    expect(grid).not.toBeNull();
  });

  it("uses responsive grid with auto-fill", () => {
    const { container } = render(
      createElement(
        EventGrid,
        baseProps({
          items: [{ id: "1", title: "Event", date: "2026-01-01" }],
        }),
      ),
    );
    const grid = container.querySelector("[style*='auto-fill']");
    expect(grid).not.toBeNull();
  });
});

describe("HeroCarousel", () => {
  const slides = [
    { desktopImage: "/slide1.jpg", alt: "Slide 1" },
    { desktopImage: "/slide2.jpg", alt: "Slide 2" },
  ];

  beforeEach(() => {
    // Mock matchMedia for reduced-motion test
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    });
  });

  it("renders loading state", () => {
    render(createElement(HeroCarousel, loadingProps()));
    expect(screen.getByText("Loading carousel…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(HeroCarousel, baseProps()));
    expect(screen.getByText("No slides configured.")).toBeDefined();
  });

  it("renders slides with carousel ARIA roles", () => {
    render(createElement(HeroCarousel, baseProps({ slides })));
    const region = screen.getByRole("region");
    expect(region.getAttribute("aria-roledescription")).toBe("carousel");
    expect(region.getAttribute("aria-label")).toBe("Hero carousel");
  });

  it("renders navigation dots for multiple slides", () => {
    render(createElement(HeroCarousel, baseProps({ slides })));
    const dots = screen.getAllByRole("tab");
    expect(dots.length).toBe(2);
  });

  it("navigates with keyboard arrows", () => {
    render(createElement(HeroCarousel, baseProps({ slides })));
    const carousel = screen.getByRole("region");
    fireEvent.keyDown(carousel, { key: "ArrowRight" });
    // After pressing right, the second dot should be selected
    const dots = screen.getAllByRole("tab");
    expect(dots[1].getAttribute("aria-selected")).toBe("true");
  });

  it("disables transitions when prefers-reduced-motion is set", () => {
    (window.matchMedia as ReturnType<typeof vi.fn>).mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));

    const { container } = render(createElement(HeroCarousel, baseProps({ slides, autoplay: true })));
    const section = container.querySelector("[data-reduced-motion='true']");
    expect(section).not.toBeNull();
  });
});

describe("MembersGrid", () => {
  it("renders loading state", () => {
    render(createElement(MembersGrid, loadingProps()));
    expect(screen.getByText("Loading members…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(MembersGrid, baseProps()));
    expect(screen.getByText("No members to display.")).toBeDefined();
  });

  it("renders members in a responsive grid", () => {
    const { container } = render(
      createElement(
        MembersGrid,
        baseProps({
          heading: "Band Members",
          members: [
            { name: "Alice", instrument: "Guitar", photo: "/alice.jpg", instagram: "@alice" },
            { name: "Bob", instrument: "Bass", photo: "/bob.jpg" },
          ],
        }),
      ),
    );
    expect(screen.getByText("Band Members")).toBeDefined();
    expect(screen.getByText("Alice")).toBeDefined();
    expect(screen.getByText("Guitar")).toBeDefined();
    expect(screen.getByText("@alice")).toBeDefined();
    const grid = container.querySelector("[style*='auto-fill']");
    expect(grid).not.toBeNull();
  });
});

describe("MediaGallery", () => {
  it("renders loading state", () => {
    render(createElement(MediaGallery, loadingProps()));
    expect(screen.getByText("Loading media…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(MediaGallery, baseProps()));
    expect(screen.getByText("No media available.")).toBeDefined();
  });

  it("renders media items with play buttons", () => {
    render(
      createElement(
        MediaGallery,
        baseProps({
          items: [{ title: "Video 1", poster: "/poster1.jpg", videoUrl: "https://youtube.com/1" }],
        }),
      ),
    );
    const playBtn = screen.getByLabelText("Play Video 1");
    expect(playBtn).toBeDefined();
  });
});

describe("MenuDisplay", () => {
  it("renders loading state", () => {
    render(createElement(MenuDisplay, loadingProps()));
    expect(screen.getByText("Loading menu…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(MenuDisplay, baseProps()));
    expect(screen.getByText("No menu pages available.")).toBeDefined();
  });

  it("renders menu with navigation", () => {
    render(
      createElement(
        MenuDisplay,
        baseProps({
          pages: [
            { front: "/page1-front.jpg", back: "/page1-back.jpg", label: "Page 1" },
            { front: "/page2-front.jpg" },
          ],
        }),
      ),
    );
    expect(screen.getByLabelText("Previous page")).toBeDefined();
    expect(screen.getByLabelText("Next page")).toBeDefined();
    expect(screen.getByText("1 / 2")).toBeDefined();
  });

  it("navigates pages on button click", () => {
    render(
      createElement(
        MenuDisplay,
        baseProps({
          pages: [{ front: "/page1.jpg" }, { front: "/page2.jpg" }],
        }),
      ),
    );
    const nextBtn = screen.getByLabelText("Next page");
    fireEvent.click(nextBtn);
    expect(screen.getByText("2 / 2")).toBeDefined();
  });
});

describe("PhotoGallery", () => {
  it("renders loading state", () => {
    render(createElement(PhotoGallery, loadingProps()));
    expect(screen.getByText("Loading photos…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(PhotoGallery, baseProps()));
    expect(screen.getByText("No photos available.")).toBeDefined();
  });

  it("renders photo sections", () => {
    render(
      createElement(
        PhotoGallery,
        baseProps({
          sections: [
            {
              title: "Gallery 1",
              images: [
                { src: "/img1.jpg", alt: "Image 1" },
                { src: "/img2.jpg", alt: "Image 2" },
              ],
            },
          ],
        }),
      ),
    );
    expect(screen.getByText("Gallery 1")).toBeDefined();
    expect(screen.getByAltText("Image 1")).toBeDefined();
    expect(screen.getByAltText("Image 2")).toBeDefined();
  });
});

describe("LunchSection", () => {
  it("renders loading state", () => {
    render(createElement(LunchSection, loadingProps()));
    expect(screen.getByText("Loading…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(LunchSection, baseProps()));
    expect(screen.getByText("No content available.")).toBeDefined();
  });

  it("renders with preview image", () => {
    render(
      createElement(
        LunchSection,
        baseProps({
          heading: "Lunch Menu",
          previewImage: "/lunch.jpg",
        }),
      ),
    );
    expect(screen.getByText("Lunch Menu")).toBeDefined();
    const img = screen.getByAltText("Lunch Menu");
    expect(img.getAttribute("src")).toBe("/lunch.jpg");
  });
});

// ---------------------------------------------------------------------------
// Promoted App-Local Components with Behavior Dispatch
// ---------------------------------------------------------------------------

describe("ContactSectionConnected", () => {
  it("renders loading state", () => {
    render(createElement(ContactSectionConnected, loadingProps()));
    expect(screen.getByText("Loading contact form…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(ContactSectionConnected, baseProps()));
    expect(screen.getByText("No contact information configured.")).toBeDefined();
  });

  it("shows success toast on form submission with onSubmit callback", async () => {
    const dispatch = vi.fn().mockResolvedValue({ ok: true });
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      createElement(
        ContactSectionConnected,
        baseProps({
          dispatch,
          onSubmit,
          heading: "Contact",
          fields: [{ name: "msg", label: "Message", type: "text" }],
        }),
      ),
    );
    const form = screen.getByText("Send").closest("form")!;
    await act(async () => {
      fireEvent.submit(form);
    });
    // onSubmit should be called, and a toast should appear in the shared region
    expect(onSubmit).toHaveBeenCalled();
    // The shared DOM toast region shows success
    const toast = document.querySelector('.cms-toast[data-severity="success"]');
    expect(toast).toBeTruthy();
  });
});

describe("ContactTabsAdvanced", () => {
  it("renders loading state", () => {
    render(createElement(ContactTabsAdvanced, loadingProps()));
    expect(screen.getByText("Loading tabs…")).toBeDefined();
  });

  it("dispatches tab-sync on tab change", () => {
    const dispatch = vi.fn().mockResolvedValue({ ok: true });
    render(
      createElement(
        ContactTabsAdvanced,
        baseProps({
          dispatch,
          tabs: [
            { id: "a", label: "Tab A", content: "A" },
            { id: "b", label: "Tab B", content: "B" },
          ],
          tabGroupId: "test-group",
        }),
      ),
    );
    fireEvent.click(screen.getByText("Tab B"));
    expect(dispatch).toHaveBeenCalledWith({
      kind: "tab-sync",
      tabGroupId: "test-group",
      tabId: "b",
    });
  });
});

describe("RadarSection", () => {
  it("renders loading state", () => {
    render(createElement(RadarSection, loadingProps()));
    expect(screen.getByText("Loading articles…")).toBeDefined();
  });

  it("renders empty state", () => {
    render(createElement(RadarSection, baseProps()));
    expect(screen.getByText("No articles available.")).toBeDefined();
  });

  it("dispatches route-navigate on article click", () => {
    const dispatch = vi.fn().mockResolvedValue({ ok: true });
    render(
      createElement(
        RadarSection,
        baseProps({
          dispatch,
          __data: [{ id: "1", title: "Article 1", slug: "article-1" }],
        }),
      ),
    );
    fireEvent.click(screen.getByText("Article 1"));
    expect(dispatch).toHaveBeenCalledWith({
      kind: "route-navigate",
      path: "/radar/article-1",
    });
  });

  it("is a real link, so keyboard activation is the browser's own", () => {
    const dispatch = vi.fn().mockResolvedValue({ ok: true });
    render(
      createElement(
        RadarSection,
        baseProps({
          dispatch,
          __data: [{ id: "2", title: "Article 2" }],
        }),
      ),
    );
    const link = screen.getByText("Article 2").closest("a")!;
    expect(link.getAttribute("href")).toBe("/radar/2");
    fireEvent.click(link);
    expect(dispatch).toHaveBeenCalledWith({
      kind: "route-navigate",
      path: "/radar/2",
    });
  });

  it("uses responsive grid", () => {
    const { container } = render(
      createElement(
        RadarSection,
        baseProps({
          __data: [
            { id: "1", title: "A1" },
            { id: "2", title: "A2" },
          ],
        }),
      ),
    );
    const grid = container.querySelector("[style*='auto-fill']");
    expect(grid).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Additional regression coverage
// ---------------------------------------------------------------------------

describe("StructuredData — XSS sanitization", () => {
  it("escapes angle brackets in JSON-LD output", () => {
    const { container } = render(
      createElement(
        StructuredData,
        baseProps({
          type: "LocalBusiness",
          schemaData: { name: "</script><img src=x onerror=alert(1)>" },
        }),
      ),
    );
    const script = container.querySelector("script[type='application/ld+json']");
    expect(script).not.toBeNull();
    // Must not contain raw < or > characters
    expect(script!.innerHTML).not.toContain("<");
    expect(script!.innerHTML).not.toContain(">");
    // Must use escaped unicode sequences
    expect(script!.innerHTML).toContain("\\u003c");
    expect(script!.innerHTML).toContain("\\u003e");
  });

  it("logs warning on error state", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(createElement(StructuredData, errorProps("Schema fetch failed")));
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("Schema fetch failed"));
    warnSpy.mockRestore();
  });
});

describe("SiteFooter — empty state", () => {
  it("renders empty state when no content is configured", () => {
    render(createElement(SiteFooter, baseProps()));
    expect(screen.getByText("No footer content configured.")).toBeDefined();
  });

  it("uses fixed copyright year from props", () => {
    render(
      createElement(
        SiteFooter,
        baseProps({
          brandName: "TestBrand",
          copyrightYear: 2025,
        }),
      ),
    );
    expect(screen.getByText(/© 2025/)).toBeDefined();
  });
});

describe("HeroCarousel — index clamping", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    });
  });

  it("clamps slide index when slides shrink", () => {
    const slides3 = [
      { desktopImage: "/s1.jpg", alt: "S1" },
      { desktopImage: "/s2.jpg", alt: "S2" },
      { desktopImage: "/s3.jpg", alt: "S3" },
    ];
    const { rerender } = render(createElement(HeroCarousel, baseProps({ slides: slides3, autoplay: false })));
    // Navigate to slide 3 (index 2)
    const carousel = screen.getByRole("region");
    fireEvent.keyDown(carousel, { key: "ArrowRight" });
    fireEvent.keyDown(carousel, { key: "ArrowRight" });
    // Now re-render with only 2 slides
    const slides2 = [
      { desktopImage: "/s1.jpg", alt: "S1" },
      { desktopImage: "/s2.jpg", alt: "S2" },
    ];
    rerender(createElement(HeroCarousel, baseProps({ slides: slides2, autoplay: false })));
    // Should not crash and dots should still be 2
    const dots = screen.getAllByRole("tab");
    expect(dots.length).toBe(2);
  });

  it("renders mobileImage via picture source element", () => {
    const slides = [{ desktopImage: "/desktop.jpg", mobileImage: "/mobile.jpg", alt: "Slide" }];
    const { container } = render(createElement(HeroCarousel, baseProps({ slides, autoplay: false })));
    const source = container.querySelector("source[media='(max-width: 768px)']");
    expect(source).not.toBeNull();
    expect(source!.getAttribute("srcset")).toBe("/mobile.jpg");
  });

  it("renders caption text below slide", () => {
    const slides = [{ desktopImage: "/img.jpg", alt: "Slide", caption: "A test caption" }];
    render(createElement(HeroCarousel, baseProps({ slides, autoplay: false })));
    expect(screen.getByText("A test caption")).toBeDefined();
  });
});

describe("ContactTabs — defaultTab fallback", () => {
  it("falls back to first tab when defaultTab is invalid", () => {
    render(
      createElement(
        ContactTabs,
        baseProps({
          tabs: [
            { id: "a", label: "Tab A", content: "Content A" },
            { id: "b", label: "Tab B", content: "Content B" },
          ],
          defaultTab: "nonexistent",
        }),
      ),
    );
    const tabA = screen.getByText("Tab A");
    expect(tabA.getAttribute("aria-selected")).toBe("true");
  });
});

describe("PhotoGallery — initialVisibleCount clamping", () => {
  it("clamps initialVisibleCount of 0 to 1", () => {
    render(
      createElement(
        PhotoGallery,
        baseProps({
          initialVisibleCount: 0,
          sections: [
            {
              title: "Section",
              images: [
                { src: "/img1.jpg", alt: "Img 1" },
                { src: "/img2.jpg", alt: "Img 2" },
              ],
            },
          ],
        }),
      ),
    );
    // With initialVisibleCount clamped to 1, at least one image should render
    expect(screen.getByAltText("Img 1")).toBeDefined();
    // "Show more" should be present since 2 images > 1 visible
    expect(screen.getByText("Show more")).toBeDefined();
  });
});

describe("PhotoGallery — focus handling", () => {
  it("moves focus to first newly revealed photo on Show more", () => {
    render(
      createElement(
        PhotoGallery,
        baseProps({
          initialVisibleCount: 2,
          sections: [
            {
              title: "Section",
              images: [
                { src: "/img1.jpg", alt: "Photo 1" },
                { src: "/img2.jpg", alt: "Photo 2" },
                { src: "/img3.jpg", alt: "Photo 3" },
                { src: "/img4.jpg", alt: "Photo 4" },
              ],
            },
          ],
        }),
      ),
    );
    // Initially only 2 photos visible
    expect(screen.getByAltText("Photo 1")).toBeDefined();
    expect(screen.getByAltText("Photo 2")).toBeDefined();
    expect(screen.queryByAltText("Photo 3")).toBeNull();

    // Click "Show more"
    fireEvent.click(screen.getByText("Show more"));

    // Now Photo 3 and 4 should be visible
    expect(screen.getByAltText("Photo 3")).toBeDefined();
    expect(screen.getByAltText("Photo 4")).toBeDefined();

    // Focus should be on the first newly revealed photo (Photo 3)
    const photo3 = screen.getByAltText("Photo 3");
    expect(document.activeElement).toBe(photo3);
    // The image should have tabindex for focus
    expect(photo3.getAttribute("tabindex")).toBe("-1");
  });
});

describe("MediaGallery — focus handling", () => {
  it("moves focus to iframe when video is played", async () => {
    render(
      createElement(
        MediaGallery,
        baseProps({
          items: [{ title: "Test Video", poster: "/poster.jpg", videoUrl: "https://example.test/video" }],
        }),
      ),
    );
    // Click play button
    const playBtn = screen.getByLabelText("Play Test Video");
    fireEvent.click(playBtn);

    // After click, iframe should appear and receive focus
    await act(async () => {
      // Wait a tick for the effect
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const iframe = screen.getByTitle("Test Video");
    expect(iframe.tagName).toBe("IFRAME");
    expect(document.activeElement).toBe(iframe);
  });
});

describe("MenuDisplay — fullscreen dialog", () => {
  it("opens fullscreen dialog on button click", () => {
    render(
      createElement(
        MenuDisplay,
        baseProps({
          pages: [{ front: "/page1.jpg" }],
          fullscreenLabel: "View fullscreen",
        }),
      ),
    );
    // Click fullscreen button
    const fullscreenBtn = screen.getByText("View fullscreen");
    expect(fullscreenBtn.getAttribute("aria-haspopup")).toBe("dialog");
    fireEvent.click(fullscreenBtn);

    // Dialog should be open
    const dialog = document.querySelector('dialog[aria-label="Menu fullscreen"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.hasAttribute("open")).toBe(true);
  });

  it("closes fullscreen dialog on close button click", () => {
    render(
      createElement(
        MenuDisplay,
        baseProps({
          pages: [{ front: "/page1.jpg" }],
        }),
      ),
    );
    // Open fullscreen
    fireEvent.click(screen.getByText("Fullscreen"));

    // Click close button
    const closeBtn = screen.getByLabelText("Close");
    fireEvent.click(closeBtn);

    // The dialog exists only while open
    expect(document.querySelector("dialog")).toBeNull();
  });
});
