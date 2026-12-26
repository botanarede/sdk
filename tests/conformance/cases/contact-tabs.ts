import { expect, it } from "vitest";
import type { ComponentAdapterHarness } from "../component-conformance.js";
import { queryAll } from "../dom.js";

export const TABS = [
  { id: "one", label: "One", sections: [] },
  { id: "two", label: "Two", sections: [] },
];

export function contactTabsCases(harness: ComponentAdapterHarness): void {
  it("moves ContactTabs selection with ArrowRight", async () => {
    const mount = harness.mount("ContactTabs", { tabs: TABS });
    try {
      const tabs = queryAll(mount.container, '[role="tab"]');
      expect(tabs).toHaveLength(2);
      expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
      expect(tabs[1]?.getAttribute("aria-selected")).toBe("false");

      await mount.keyDown('[role="tab"]', "ArrowRight");

      const after = queryAll(mount.container, '[role="tab"]');
      expect(after[0]?.getAttribute("aria-selected")).toBe("false");
      expect(after[1]?.getAttribute("aria-selected")).toBe("true");
    } finally {
      mount.unmount();
    }
  });
}
