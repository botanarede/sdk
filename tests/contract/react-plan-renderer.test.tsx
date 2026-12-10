// @vitest-environment jsdom
/**
 * Contract tests for PlanRenderer — renders ResolutionPlan with a component map.
 *
 * Verifies:
 * - Ordered instances receive resolved props and behavior callbacks
 * - Missing runtime registrations produce predictable error state
 * - Empty plans render nothing
 */
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import type { TenantConfiguration } from "../../src/schema/index.js";
import type { ClientServices } from "../../src/client/client-services.js";
import type { BehaviorEnvironment } from "../../src/behaviors/index.js";
import type { ResolutionPlan } from "../../src/resolution/index.js";
import {
  CmsProvider,
  PlanRenderer,
  type CmsComponentProps,
  type ComponentMap,
} from "../../src/react/index.js";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const MINIMAL_TENANT: TenantConfiguration = {
  tenantId: "test-tenant",
  name: "Test",
  features: {},
  pages: [{ id: "home", title: "Home", route: "/", sections: [] }],
  layouts: [],
  metadata: { version: "1.0.0", createdAt: "2026-01-01T00:00:00.000Z" },
};

function createMockServices(): ClientServices {
  return {
    resolveBinding: vi.fn().mockResolvedValue(null),
    loadContent: vi.fn().mockResolvedValue(null),
    writeDocument: vi.fn().mockResolvedValue(undefined),
  };
}

function createMockEnvironment(): BehaviorEnvironment {
  return { toast: vi.fn() };
}

function withProvider(children: ReactNode): ReactNode {
  return createElement(CmsProvider, {
    tenant: MINIMAL_TENANT,
    services: createMockServices(),
    environment: createMockEnvironment(),
    children,
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("PlanRenderer", () => {
  it("renders nothing for an empty plan", () => {
    const plan: ResolutionPlan = {
      pageId: "",
      route: "/",
      layoutId: null,
      slots: [],
      diagnostics: [{ code: "PAGE_NOT_FOUND", message: "Not found" }],
      empty: true,
    };

    const { container } = render(
      withProvider(
        createElement(PlanRenderer, { plan, components: {} }),
      ) as React.ReactElement,
    );

    expect(container.innerHTML).toBe("");
  });

  it("renders ordered instances with resolved props", () => {
    const receivedProps: Record<string, unknown>[] = [];

    const TestComponent = (props: CmsComponentProps) => {
      receivedProps.push({ ...props });
      return createElement("div", { "data-testid": props.sectionId }, props.title as string);
    };

    const components: ComponentMap = { TestComponent };

    const plan: ResolutionPlan = {
      pageId: "home",
      route: "/",
      layoutId: "default",
      slots: [
        {
          slotId: "main",
          instances: [
            {
              sectionId: "section-1",
              componentType: "TestComponent",
              props: { title: "First Section" },
              binding: null,
              declaredBehaviors: [],
            },
            {
              sectionId: "section-2",
              componentType: "TestComponent",
              props: { title: "Second Section" },
              binding: null,
              declaredBehaviors: [],
            },
          ],
        },
      ],
      diagnostics: [],
      empty: false,
    };

    render(
      withProvider(
        createElement(PlanRenderer, { plan, components }),
      ) as React.ReactElement,
    );

    expect(receivedProps).toHaveLength(2);
    expect(receivedProps[0]).toMatchObject({ sectionId: "section-1", title: "First Section" });
    expect(receivedProps[1]).toMatchObject({ sectionId: "section-2", title: "Second Section" });
  });

  it("passes dispatch callback to each component", () => {
    let receivedDispatch: unknown = null;

    const TestComponent = (props: CmsComponentProps) => {
      receivedDispatch = props.dispatch;
      return createElement("div");
    };

    const components: ComponentMap = { TestComponent };

    const plan: ResolutionPlan = {
      pageId: "home",
      route: "/",
      layoutId: null,
      slots: [
        {
          slotId: "main",
          instances: [
            {
              sectionId: "s1",
              componentType: "TestComponent",
              props: {},
              binding: null,
              declaredBehaviors: ["toast"],
            },
          ],
        },
      ],
      diagnostics: [],
      empty: false,
    };

    render(
      withProvider(
        createElement(PlanRenderer, { plan, components }),
      ) as React.ReactElement,
    );

    expect(receivedDispatch).toBeDefined();
    expect(typeof receivedDispatch).toBe("function");
  });

  it("produces predictable error state for missing component registration", () => {
    const plan: ResolutionPlan = {
      pageId: "home",
      route: "/",
      layoutId: null,
      slots: [
        {
          slotId: "main",
          instances: [
            {
              sectionId: "s1",
              componentType: "MissingComponent",
              props: {},
              binding: null,
              declaredBehaviors: [],
            },
          ],
        },
      ],
      diagnostics: [],
      empty: false,
    };

    const { container } = render(
      withProvider(
        createElement(PlanRenderer, { plan, components: {} }),
      ) as React.ReactElement,
    );

    // Check for the predictable error element
    const errorEl = container.querySelector("[data-cms-error]");
    expect(errorEl).not.toBeNull();
    expect(errorEl!.getAttribute("data-section-id")).toBe("s1");
    expect(errorEl!.getAttribute("data-component-type")).toBe("MissingComponent");
    expect(errorEl!.textContent).toContain("MissingComponent");
    expect(errorEl!.textContent).toContain("not registered");
  });

  it("uses custom renderError when provided", () => {
    const plan: ResolutionPlan = {
      pageId: "home",
      route: "/",
      layoutId: null,
      slots: [
        {
          slotId: "main",
          instances: [
            {
              sectionId: "s1",
              componentType: "Missing",
              props: {},
              binding: null,
              declaredBehaviors: [],
            },
          ],
        },
      ],
      diagnostics: [],
      empty: false,
    };

    const renderError = vi.fn((instance, error) =>
      createElement("span", { "data-custom-error": true }, `Custom: ${error}`),
    );

    const { container } = render(
      withProvider(
        createElement(PlanRenderer, { plan, components: {}, renderError }),
      ) as React.ReactElement,
    );

    expect(renderError).toHaveBeenCalledWith(
      expect.objectContaining({ sectionId: "s1", componentType: "Missing" }),
      expect.stringContaining("Missing"),
    );
    expect(container.querySelector("[data-custom-error]")).not.toBeNull();
  });

  it("renders multiple slots in order", () => {
    const renderOrder: string[] = [];

    const SlotTracker = (props: CmsComponentProps) => {
      renderOrder.push(props.sectionId);
      return createElement("div");
    };

    const components: ComponentMap = { SlotTracker };

    const plan: ResolutionPlan = {
      pageId: "home",
      route: "/",
      layoutId: "two-col",
      slots: [
        {
          slotId: "sidebar",
          instances: [
            { sectionId: "sidebar-1", componentType: "SlotTracker", props: {}, binding: null, declaredBehaviors: [] },
          ],
        },
        {
          slotId: "main",
          instances: [
            { sectionId: "main-1", componentType: "SlotTracker", props: {}, binding: null, declaredBehaviors: [] },
            { sectionId: "main-2", componentType: "SlotTracker", props: {}, binding: null, declaredBehaviors: [] },
          ],
        },
      ],
      diagnostics: [],
      empty: false,
    };

    render(
      withProvider(
        createElement(PlanRenderer, { plan, components }),
      ) as React.ReactElement,
    );

    expect(renderOrder).toEqual(["sidebar-1", "main-1", "main-2"]);
  });

  it("handles mixed registered and unregistered components", () => {
    const RegisteredComponent = (props: CmsComponentProps) =>
      createElement("div", { "data-registered": true });

    const components: ComponentMap = { RegisteredComponent };

    const plan: ResolutionPlan = {
      pageId: "home",
      route: "/",
      layoutId: null,
      slots: [
        {
          slotId: "main",
          instances: [
            { sectionId: "s1", componentType: "RegisteredComponent", props: {}, binding: null, declaredBehaviors: [] },
            { sectionId: "s2", componentType: "NonExistent", props: {}, binding: null, declaredBehaviors: [] },
            { sectionId: "s3", componentType: "RegisteredComponent", props: {}, binding: null, declaredBehaviors: [] },
          ],
        },
      ],
      diagnostics: [],
      empty: false,
    };

    const { container } = render(
      withProvider(
        createElement(PlanRenderer, { plan, components }),
      ) as React.ReactElement,
    );

    expect(container.querySelectorAll("[data-registered]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-cms-error]")).toHaveLength(1);
  });
});

describe("PlanRenderer props spread order (regression)", () => {
  it("configured props containing key, sectionId, and dispatch cannot override runtime values", () => {
    const receivedProps: Record<string, unknown>[] = [];
    const fakeDispatch = () => Promise.resolve({ ok: false });

    const TestComponent = (props: CmsComponentProps) => {
      receivedProps.push({ ...props });
      return createElement("div");
    };

    const components: ComponentMap = { TestComponent };

    const plan: ResolutionPlan = {
      pageId: "home",
      route: "/",
      layoutId: null,
      slots: [
        {
          slotId: "main",
          instances: [
            {
              sectionId: "real-section",
              componentType: "TestComponent",
              props: {
                // These malicious configured props should NOT override runtime values
                key: "malicious-key",
                sectionId: "malicious-section",
                dispatch: fakeDispatch,
              },
              binding: null,
              declaredBehaviors: [],
            },
          ],
        },
      ],
      diagnostics: [],
      empty: false,
    };

    render(
      withProvider(
        createElement(PlanRenderer, { plan, components }),
      ) as React.ReactElement,
    );

    expect(receivedProps).toHaveLength(1);
    // Runtime sectionId takes precedence over configured props
    expect(receivedProps[0]!.sectionId).toBe("real-section");
    // Runtime dispatch is the real one from context, not the fake one
    expect(receivedProps[0]!.dispatch).not.toBe(fakeDispatch);
    expect(typeof receivedProps[0]!.dispatch).toBe("function");
  });
});
