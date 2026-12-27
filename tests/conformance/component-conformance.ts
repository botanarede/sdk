import { describe, expect, it } from "vitest";
import type { BehaviorPayload } from "../../src/behaviors/index.js";
import { faqAccordionCases, FAQ_PROPS } from "./cases/faq-accordion.js";
import { contactSectionCases } from "./cases/contact-section.js";
import { contactTabsAdvancedCases } from "./cases/contact-tabs-advanced.js";
import { contactTabsCases } from "./cases/contact-tabs.js";
import { itemShowcaseCases } from "./cases/item-showcase.js";
import { textMediaCases, TEXT_MEDIA_PROPS } from "./cases/text-media.js";
import { query } from "./dom.js";

export interface ComponentAdapterMount {
  readonly container: HTMLElement;
  /** Behaviour payloads the host environment received, in order. */
  readonly dispatched: readonly BehaviorPayload[];
  settle(): Promise<void>;
  click(selector: string): Promise<void>;
  keyDown(selector: string, key: string): Promise<void>;
  unmount(): void;
}

export interface ComponentAdapterHarness {
  /** Render one section of `componentKey` with `props` through the adapter's own renderer and component map. */
  mount(componentKey: string, props: Record<string, unknown>): ComponentAdapterMount;
}

/** Conformance cases per registry key; a new component adds one file under cases/ and one line here. */
export const CONFORMANCE_CASES: Readonly<Record<string, (harness: ComponentAdapterHarness) => void>> = {
  TextMedia: textMediaCases,
  FaqAccordion: faqAccordionCases,
  ContactTabs: contactTabsCases,
  ContactSection: contactSectionCases,
  ContactTabsAdvanced: contactTabsAdvancedCases,
  ItemShowcase: itemShowcaseCases,
};

/**
 * Adapter-neutral DOM conformance cases. A framework adapter supplies the mount
 * harness; the cases only use DOM semantics and the declared behaviour payload.
 */
export function describeComponentConformance(adapterName: string, harness: ComponentAdapterHarness): void {
  describe(`component adapter conformance: ${adapterName}`, () => {
    for (const registerCases of Object.values(CONFORMANCE_CASES)) {
      registerCases(harness);
    }

    it("renders the component error state", () => {
      const mount = harness.mount("FaqAccordion", { __error: "Synthetic failure" });
      try {
        expect(query(mount.container, '[role="alert"]').textContent).toContain("Synthetic failure");
      } finally {
        mount.unmount();
      }
    });

    it("renders a missing-component error", () => {
      const mount = harness.mount("NotAComponent", {});
      try {
        expect(query(mount.container, "[data-cms-error]").textContent).toContain("NotAComponent");
      } finally {
        mount.unmount();
      }
    });

    it("cleans up rendered DOM on unmount", () => {
      const staticMount = harness.mount("TextMedia", TEXT_MEDIA_PROPS);
      staticMount.unmount();
      expect(staticMount.container.innerHTML).toBe("");

      const ariaMount = harness.mount("FaqAccordion", FAQ_PROPS);
      ariaMount.unmount();
      expect(document.querySelectorAll("[data-section-id]")).toHaveLength(0);
    });
  });
}
