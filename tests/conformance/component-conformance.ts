import { describe, expect, it } from "vitest";
import type { BehaviorPayload } from "../../src/behaviors/index.js";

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

function query(container: HTMLElement, selector: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

function queryAll(container: HTMLElement, selector: string): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(selector)];
}

function associatedLabel(container: HTMLElement, field: HTMLElement): string {
  if (!field.id) return "";
  return query(container, `label[for="${field.id}"]`).textContent ?? "";
}

const TEXT_MEDIA_PROPS = {
  heading: "Text and media",
  paragraphs: ["Synthetic body copy."],
  imagePosition: "right",
};

const FAQ_PROPS = {
  heading: "Questions",
  items: [
    { question: "Q one?", answer: "A one." },
    { question: "Q two?", answer: "A two." },
  ],
};

const TABS = [
  { id: "one", label: "One", sections: [] },
  { id: "two", label: "Two", sections: [] },
];

const CONTACT_SECTION_PROPS = {
  heading: "Contact",
  email: "hello@example.com",
  fields: [
    { name: "name", label: "Name", type: "text", required: true },
    { name: "message", label: "Message", type: "textarea", required: true },
  ],
  submitLabel: "Send",
};

/**
 * Adapter-neutral DOM conformance cases. A framework adapter supplies the mount
 * harness; the cases only use DOM semantics and the declared behaviour payload.
 */
export function describeComponentConformance(adapterName: string, harness: ComponentAdapterHarness): void {
  describe(`component adapter conformance: ${adapterName}`, () => {
    it("renders the static TextMedia heading", () => {
      const mount = harness.mount("TextMedia", TEXT_MEDIA_PROPS);
      try {
        expect(query(mount.container, "h2").textContent).toBe("Text and media");
      } finally {
        mount.unmount();
      }
    });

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
