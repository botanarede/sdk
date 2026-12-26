// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, vi } from "vitest";
import type { BehaviorEnvironment, BehaviorPayload } from "../../src/behaviors/index.js";
import type { ClientServices } from "../../src/client/client-services.js";
import type { ResolutionPlan } from "../../src/resolution/index.js";
import type { TenantConfiguration } from "../../src/schema/index.js";
import { CmsProvider, PlanRenderer, type CmsComponentProps, type ComponentMap } from "../../src/react/index.js";
import * as Components from "../../src/react/components/index.js";
import {
  describeComponentConformance,
  type ComponentAdapterHarness,
  type ComponentAdapterMount,
} from "./component-conformance.js";

const MINIMAL_TENANT: TenantConfiguration = {
  tenantId: "test-tenant",
  name: "Test",
  features: {},
  pages: [{ id: "home", title: "Home", route: "/", sections: [] }],
  layouts: [],
  metadata: { version: "1.0.0", createdAt: "2026-01-01T00:00:00.000Z" },
};

const components: ComponentMap = Object.fromEntries(
  Object.entries(Components)
    .filter(([, value]) => typeof value === "function")
    .map(([key, value]) => [key, value as ComponentType<CmsComponentProps>]),
);

function createMockServices(): ClientServices {
  return {
    resolveBinding: vi.fn().mockResolvedValue(null),
    loadContent: vi.fn().mockResolvedValue(null),
    writeDocument: vi.fn().mockResolvedValue(undefined),
  };
}

function mountComponent(componentKey: string, props: Record<string, unknown>): ComponentAdapterMount {
  const dispatched: BehaviorPayload[] = [];
  const environment: BehaviorEnvironment = {
    toast: vi.fn(),
    "tab-sync": (payload) => {
      dispatched.push(payload);
    },
  };
  const plan: ResolutionPlan = {
    pageId: "home",
    route: "/",
    layoutId: null,
    slots: [
      {
        slotId: "main",
        instances: [
          {
            sectionId: "conformance-section",
            componentType: componentKey,
            props,
            binding: null,
            declaredBehaviors: [],
          },
        ],
      },
    ],
    diagnostics: [],
    empty: false,
  };

  const view = render(
    <CmsProvider tenant={MINIMAL_TENANT} services={createMockServices()} environment={environment}>
      <PlanRenderer plan={plan} components={components} />
    </CmsProvider>,
  );
  const container = view.container;

  function find(selector: string): HTMLElement {
    const target = container.querySelector<HTMLElement>(selector);
    if (!target) throw new Error(`Missing element: ${selector}`);
    return target;
  }

  return {
    container,
    dispatched,
    async settle() {
      await act(async () => {
        await Promise.resolve();
      });
    },
    async click(selector) {
      const target = find(selector);
      await act(async () => {
        fireEvent.click(target);
        await Promise.resolve();
      });
    },
    async keyDown(selector, key) {
      const target = find(selector);
      target.focus();
      await act(async () => {
        fireEvent.keyDown(target, { key });
        await Promise.resolve();
      });
    },
    unmount() {
      view.unmount();
    },
  };
}

const harness: ComponentAdapterHarness = {
  mount: mountComponent,
};

afterEach(cleanup);

describeComponentConformance("react", harness);
