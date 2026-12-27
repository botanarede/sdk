import { expect, it } from "vitest";
import type { ComponentAdapterHarness } from "../component-conformance.js";
import { query, queryAll } from "../dom.js";

const IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='48'%3E%3Crect width='32' height='48' fill='%23557799'/%3E%3C/svg%3E";

export const ITEM_SHOWCASE_PROPS = {
  heading: "Items",
  fieldMap: { title: "name", description: "about", value: "amount", group: "kind", image: "picture" },
  valueFormat: { kind: "number", locale: "en" },
  items: [
    { name: "One", about: "First details", amount: 10, kind: "First", picture: IMAGE },
    { name: "Two", about: "Second details", amount: 20, kind: "Second", picture: IMAGE },
    { name: "Three", about: "Third details", amount: 30, kind: "Second" },
  ],
};

export function itemShowcaseCases(harness: ComponentAdapterHarness): void {
  it("derives tabs from the mapped group and moves selection with the keyboard", async () => {
    const mount = harness.mount("ItemShowcase", ITEM_SHOWCASE_PROPS);
    try {
      const tabs = queryAll(mount.container, '[role="tab"]');
      expect(tabs).toHaveLength(2);
      expect(tabs.map((tab) => tab.textContent)).toEqual(["First", "Second"]);
      await mount.keyDown('[role="tab"]', "ArrowRight");
      const after = queryAll(mount.container, '[role="tab"]');
      expect(after[0]?.getAttribute("aria-selected")).toBe("false");
      expect(after[1]?.getAttribute("aria-selected")).toBe("true");
      expect(query(mount.container, '[role="tabpanel"]').textContent).toContain("Two");
    } finally {
      mount.unmount();
    }
  });

  it("exposes carousel slide state and controls", async () => {
    const mount = harness.mount("ItemShowcase", ITEM_SHOWCASE_PROPS);
    try {
      expect(query(mount.container, '[aria-roledescription="slide"]').getAttribute("aria-label")).toBe("Slide 1 of 2");
      await mount.click('button[aria-label="Next image"]');
      expect(query(mount.container, '[aria-roledescription="slide"]').getAttribute("aria-label")).toBe("Slide 2 of 2");
      await mount.click('button[aria-label="Previous image"]');
      expect(query(mount.container, '[aria-roledescription="slide"]').getAttribute("aria-label")).toBe("Slide 1 of 2");
    } finally {
      mount.unmount();
    }
  });

  it("opens a row description as an accessible disclosure", async () => {
    const mount = harness.mount("ItemShowcase", ITEM_SHOWCASE_PROPS);
    try {
      const button = query(mount.container, "button[aria-expanded]");
      expect(button.getAttribute("aria-expanded")).toBe("false");
      const panelId = button.getAttribute("aria-controls") as string;
      await mount.click("button[aria-expanded]");
      const panel = document.getElementById(panelId);
      expect(panel?.getAttribute("role")).toBe("region");
      expect(panel?.hasAttribute("hidden")).toBe(false);
      expect(panel?.textContent).toContain("First details");
    } finally {
      mount.unmount();
    }
  });
}
