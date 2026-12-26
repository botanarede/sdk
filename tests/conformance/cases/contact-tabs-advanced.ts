import { expect, it } from "vitest";
import type { ComponentAdapterHarness } from "../component-conformance.js";
import { TABS } from "./contact-tabs.js";

export function contactTabsAdvancedCases(harness: ComponentAdapterHarness): void {
  it("dispatches the declared tab-sync payload", async () => {
    const mount = harness.mount("ContactTabsAdvanced", {
      tabGroupId: "synthetic-group",
      tabs: TABS,
    });
    try {
      await mount.click('[role="tab"][id$="-tab-two"]');
      await mount.settle();
      expect(mount.dispatched).toContainEqual({
        kind: "tab-sync",
        tabGroupId: "synthetic-group",
        tabId: "two",
      });
    } finally {
      mount.unmount();
    }
  });
}
