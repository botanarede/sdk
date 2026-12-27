import { expect, it } from "vitest";
import type { ComponentAdapterHarness } from "../component-conformance.js";
import { query } from "../dom.js";

export const CONTACT_SECTION_PROPS = {
  heading: "Contact",
  email: "hello@example.com",
  submitLabel: "Send",
};

export function contactSectionCases(harness: ComponentAdapterHarness): void {
  it("shows the ContactSection contact links and no form without an API", () => {
    const mount = harness.mount("ContactSection", CONTACT_SECTION_PROPS);
    try {
      expect(query(mount.container, "a").getAttribute("href")).toBe("mailto:hello@example.com");
      expect(mount.container.querySelector("form, input, textarea, button")).toBeNull();
    } finally {
      mount.unmount();
    }
  });
}
