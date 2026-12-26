import { expect, it } from "vitest";
import type { ComponentAdapterHarness } from "../component-conformance.js";
import { associatedLabel, query } from "../dom.js";

export const CONTACT_SECTION_PROPS = {
  heading: "Contact",
  email: "hello@example.com",
  fields: [
    { name: "name", label: "Name", type: "text", required: true },
    { name: "message", label: "Message", type: "textarea", required: true },
  ],
  submitLabel: "Send",
};

export function contactSectionCases(harness: ComponentAdapterHarness): void {
  it("labels required ContactSection fields and disables the form without an API", () => {
    const mount = harness.mount("ContactSection", CONTACT_SECTION_PROPS);
    try {
      const name = query(mount.container, 'input[name="name"]');
      const message = query(mount.container, 'textarea[name="message"]');
      expect(name.hasAttribute("required")).toBe(true);
      expect(message.hasAttribute("required")).toBe(true);
      expect(associatedLabel(mount.container, name)).toContain("Name");
      expect(associatedLabel(mount.container, message)).toContain("Message");

      const submit = query(mount.container, 'button[type="submit"]');
      expect(submit.textContent).toBe("Send");
      expect((submit as HTMLButtonElement).disabled).toBe(true);
      expect(submit.getAttribute("aria-disabled")).toBe("true");
      expect(query(mount.container, '[role="status"]').textContent).toContain("This form is not available yet.");
    } finally {
      mount.unmount();
    }
  });
}
