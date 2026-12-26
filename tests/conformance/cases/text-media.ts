import { expect, it } from "vitest";
import type { ComponentAdapterHarness } from "../component-conformance.js";
import { query } from "../dom.js";

export const TEXT_MEDIA_PROPS = {
  heading: "Text and media",
  paragraphs: ["Synthetic body copy."],
  imagePosition: "right",
};

export function textMediaCases(harness: ComponentAdapterHarness): void {
  it("renders the static TextMedia heading", () => {
    const mount = harness.mount("TextMedia", TEXT_MEDIA_PROPS);
    try {
      expect(query(mount.container, "h2").textContent).toBe("Text and media");
    } finally {
      mount.unmount();
    }
  });
}
