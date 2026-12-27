// @vitest-environment jsdom
import { createElement } from "react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PhotoGallery } from "../../src/react/components/photo-gallery";

const images = [
  { src: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", alt: "One" },
  { src: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", alt: "Two" },
  { src: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", alt: "Three" },
];

// Captured from the component before these props, with legacy props only. Keep this
// byte-for-byte: new style tags, data attributes or phone overrides must be opt-in through
// gap/rounded/aspect.
const LEGACY_GALLERY_HTML = `<section data-section-id="gallery" style="padding: 2rem 1rem; color: var(--cms-color-text); font-family: var(--cms-font-body, -apple-system, BlinkMacSystemFont, &quot;Segoe UI&quot;, Roboto, &quot;Helvetica Neue&quot;, Arial, sans-serif);" aria-label="Photo Gallery"><div style="margin-bottom: 2rem;"><div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(max(140px, 33.3333% - 1px - 0.333333rem), 1fr)); gap: 0.5rem;"><img width="384" height="256" loading="lazy" decoding="async" alt="One" style="width: 100%; height: 10rem; object-fit: cover; border-radius: 0.375rem; cursor: pointer;" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="><img width="384" height="256" loading="lazy" decoding="async" alt="Two" style="width: 100%; height: 10rem; object-fit: cover; border-radius: 0.375rem; cursor: pointer;" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="></div><button style="display: block; margin: 1rem auto 0px; padding: 0.5rem 1rem; border: 1px solid var(--cms-color-border); border-radius: 0.375rem; background: none; color: var(--cms-color-accent); cursor: pointer; font-size: 0.875rem;">Show more</button></div></section>`;

describe("PhotoGallery legacy output", () => {
  it("stays byte-identical when only the pre-existing props are used", () => {
    const { container } = render(
      createElement(PhotoGallery, {
        sectionId: "gallery",
        componentType: "PhotoGallery",
        dispatch: async () => ({ ok: true }) as never,
        heading: "Gallery",
        sections: [{ heading: "First", images }],
        columns: 3,
        initialVisibleCount: 2,
      }),
    );
    expect(container.innerHTML).toBe(LEGACY_GALLERY_HTML);
  });
});
