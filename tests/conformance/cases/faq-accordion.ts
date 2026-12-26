import { expect, it } from "vitest";
import type { ComponentAdapterHarness } from "../component-conformance.js";
import { query, queryAll } from "../dom.js";

export const FAQ_PROPS = {
  heading: "Questions",
  items: [
    { question: "Q one?", answer: "A one." },
    { question: "Q two?", answer: "A two." },
  ],
};

export function faqAccordionCases(harness: ComponentAdapterHarness): void {
  it("exposes FaqAccordion ARIA state and toggles the controlled region", async () => {
    const mount = harness.mount("FaqAccordion", FAQ_PROPS);
    try {
      const buttons = queryAll(mount.container, "button[aria-expanded]");
      expect(buttons).toHaveLength(2);
      for (const button of buttons) {
        expect(button.getAttribute("aria-expanded")).toBe("false");
      }

      await mount.click("button[aria-expanded]");

      const first = query(mount.container, "button[aria-expanded]");
      expect(first.getAttribute("aria-expanded")).toBe("true");
      const panelId = first.getAttribute("aria-controls");
      expect(panelId).toBeTruthy();
      const panel = document.getElementById(panelId as string);
      expect(panel?.getAttribute("role")).toBe("region");
      expect(panel?.textContent).toContain("A one.");
    } finally {
      mount.unmount();
    }
  });
}
