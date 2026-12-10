// @vitest-environment jsdom
/**
 * Contract tests for the /react entry (@botanarede/sdk/react).
 *
 * Verifies the React entry exports, provider behavior, hooks, and renderer
 * behave as specified.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createElement } from "react";
import { renderHook, render, act } from "@testing-library/react";
import type { ReactNode } from "react";
import type { TenantConfiguration } from "../../src/schema/index.js";
import type { ClientServices } from "../../src/client/client-services.js";
import type { BehaviorEnvironment } from "../../src/behaviors/index.js";
import type { ResolutionPlan } from "../../src/resolution/index.js";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const MINIMAL_TENANT: TenantConfiguration = {
  tenantId: "test-tenant",
  name: "Test Tenant",
  features: {},
  pages: [
    {
      id: "home",
      title: "Home",
      route: "/",
      sections: [],
    },
  ],
  layouts: [],
  metadata: {
    version: "1.0.0",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
};

function createMockServices(): ClientServices {
  return {
    resolveBinding: vi.fn().mockResolvedValue(null),
    loadContent: vi.fn().mockResolvedValue(null),
    writeDocument: vi.fn().mockResolvedValue(undefined),
  };
}

function createMockEnvironment(): BehaviorEnvironment {
  return {
    "route-navigate": vi.fn(),
    "hash-navigate": vi.fn(),
    "external-link": vi.fn(),
    "dialog-open": vi.fn(),
    "dialog-close": vi.fn(),
    "tab-sync": vi.fn(),
    toast: vi.fn(),
    "fullscreen-media": vi.fn(),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("/react entry exports", () => {
  it("exports CmsProvider", async () => {
    const { CmsProvider } = await import("../../src/react/index.js");
    expect(CmsProvider).toBeDefined();
    expect(typeof CmsProvider).toBe("function");
  });

  it("exports hooks", async () => {
    const { useTenant, useServices, useBehavior, useBehaviorEnvironment, useBinding } =
      await import("../../src/react/index.js");
    expect(typeof useTenant).toBe("function");
    expect(typeof useServices).toBe("function");
    expect(typeof useBehavior).toBe("function");
    expect(typeof useBehaviorEnvironment).toBe("function");
    expect(typeof useBinding).toBe("function");
  });

  it("exports PlanRenderer", async () => {
    const { PlanRenderer } = await import("../../src/react/index.js");
    expect(PlanRenderer).toBeDefined();
    expect(typeof PlanRenderer).toBe("function");
  });

  it("exports CmsMarkdown", async () => {
    const { CmsMarkdown } = await import("../../src/react/index.js");
    expect(CmsMarkdown).toBeDefined();
    expect(typeof CmsMarkdown).toBe("function");
  });

  it("exports type-level interfaces (BindingState, CmsComponentProps, etc.)", async () => {
    // Type-only exports cannot be tested at runtime, but we verify
    // the module resolves without error
    const mod = await import("../../src/react/index.js");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});

describe("CmsProvider", () => {
  it("provides tenant configuration to the tree", async () => {
    const { CmsProvider, useTenant } = await import("../../src/react/index.js");

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services: createMockServices(),
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useTenant(), { wrapper });
    expect(result.current).toBe(MINIMAL_TENANT);
  });

  it("provides client services to the tree", async () => {
    const { CmsProvider, useServices } = await import("../../src/react/index.js");
    const services = createMockServices();

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useServices(), { wrapper });
    expect(result.current).toBe(services);
  });

  it("provides typed behavior dispatch (BehaviorDispatchResult)", async () => {
    const { CmsProvider, useBehavior } = await import("../../src/react/index.js");
    const environment = createMockEnvironment();

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services: createMockServices(),
        environment,
        children,
      });

    const { result } = renderHook(() => useBehavior(), { wrapper });

    // Dispatch should return BehaviorDispatchResult, not void
    const dispatchResult = await result.current({
      kind: "toast",
      message: "Hello",
      severity: "info",
    });
    expect(dispatchResult).toHaveProperty("ok", true);
    expect(dispatchResult).toHaveProperty("kind", "toast");
  });

  it("behavior dispatch returns failure result without throwing", async () => {
    const { CmsProvider, useBehavior } = await import("../../src/react/index.js");

    // Environment with a failing handler
    const environment: BehaviorEnvironment = {
      toast: () => {
        throw new Error("handler crash");
      },
    };

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services: createMockServices(),
        environment,
        children,
      });

    const { result } = renderHook(() => useBehavior(), { wrapper });

    const dispatchResult = await result.current({
      kind: "toast",
      message: "Hello",
    });
    expect(dispatchResult.ok).toBe(false);
    if (!dispatchResult.ok) {
      expect(dispatchResult.error.code).toBe("ENVIRONMENT_FAILURE");
    }
  });

  it("provides behavior environment via useBehaviorEnvironment", async () => {
    const { CmsProvider, useBehaviorEnvironment } = await import(
      "../../src/react/index.js"
    );
    const environment = createMockEnvironment();

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services: createMockServices(),
        environment,
        children,
      });

    const { result } = renderHook(() => useBehaviorEnvironment(), { wrapper });
    expect(result.current).toBe(environment);
  });
});

describe("hooks outside provider", () => {
  it("useTenant throws outside CmsProvider", async () => {
    const { useTenant } = await import("../../src/react/index.js");
    expect(() => renderHook(() => useTenant())).toThrow(/CmsProvider/);
  });

  it("useBehavior throws outside CmsProvider", async () => {
    const { useBehavior } = await import("../../src/react/index.js");
    expect(() => renderHook(() => useBehavior())).toThrow(/CmsProvider/);
  });

  it("useServices throws outside CmsProvider", async () => {
    const { useServices } = await import("../../src/react/index.js");
    expect(() => renderHook(() => useServices())).toThrow(/CmsProvider/);
  });

  it("useBinding throws outside CmsProvider", async () => {
    const { useBinding } = await import("../../src/react/index.js");
    expect(() => renderHook(() => useBinding(null))).toThrow(/CmsProvider/);
  });
});

describe("useBinding", () => {
  it("returns empty state for null binding", async () => {
    const { CmsProvider, useBinding } = await import("../../src/react/index.js");

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services: createMockServices(),
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useBinding(null), { wrapper });
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.empty).toBe(true);
  });

  it("returns loading state initially for a valid binding", async () => {
    const { CmsProvider, useBinding } = await import("../../src/react/index.js");

    // Create a service that never resolves (pending promise)
    const services = createMockServices();
    (services.resolveBinding as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise(() => {}),
    );

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const binding = { type: "document" as const, path: "test/doc", publicRead: true };
    const { result } = renderHook(() => useBinding(binding), { wrapper });
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.empty).toBe(false);
  });

  it("returns data state after successful resolution", async () => {
    const { CmsProvider, useBinding } = await import("../../src/react/index.js");
    const mockData = { id: "doc1", title: "Test" };
    const services = createMockServices();
    (services.resolveBinding as ReturnType<typeof vi.fn>).mockResolvedValue(mockData);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const binding = { type: "document" as const, path: "test/doc", publicRead: true };
    const { result } = renderHook(() => useBinding(binding), { wrapper });

    // Wait for async resolution
    await vi.waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toEqual(mockData);
    expect(result.current.error).toBeNull();
    expect(result.current.empty).toBe(false);
  });

  it("returns error state on resolution failure", async () => {
    const { CmsProvider, useBinding } = await import("../../src/react/index.js");
    const services = createMockServices();
    (services.resolveBinding as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("DB unavailable"),
    );

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const binding = { type: "document" as const, path: "test/doc", publicRead: true };
    const { result } = renderHook(() => useBinding(binding), { wrapper });

    await vi.waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error!.message).toBe("DB unavailable");
    expect(result.current.empty).toBe(false);
  });

  it("returns empty=true for null document result", async () => {
    const { CmsProvider, useBinding } = await import("../../src/react/index.js");
    const services = createMockServices();
    (services.resolveBinding as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const binding = { type: "document" as const, path: "test/doc", publicRead: true };
    const { result } = renderHook(() => useBinding(binding), { wrapper });

    await vi.waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toBeNull();
    expect(result.current.empty).toBe(true);
  });

  it("returns empty=true for empty collection result", async () => {
    const { CmsProvider, useBinding } = await import("../../src/react/index.js");
    const services = createMockServices();
    (services.resolveBinding as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const binding = { type: "collection" as const, path: "test/items", publicRead: true };
    const { result } = renderHook(() => useBinding(binding), { wrapper });

    await vi.waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toEqual([]);
    expect(result.current.empty).toBe(true);
  });
});

describe("useWriteDocument", () => {
  it("starts in idle state", async () => {
    const { CmsProvider, useWriteDocument } = await import("../../src/react/index.js");

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services: createMockServices(),
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useWriteDocument("test/doc"), { wrapper });
    expect(result.current.isPending).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("transitions through pending then success on successful write", async () => {
    const { CmsProvider, useWriteDocument } = await import("../../src/react/index.js");
    const services = createMockServices();
    (services.writeDocument as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useWriteDocument("test/doc"), { wrapper });

    await act(async () => {
      await result.current.mutate({ title: "New" });
    });

    expect(result.current.isPending).toBe(false);
    expect(result.current.isSuccess).toBe(true);
    expect(result.current.isError).toBe(false);
    expect(result.current.error).toBeNull();
    expect(services.writeDocument).toHaveBeenCalledWith("test/doc", { title: "New" });
  });

  it("transitions to error state on failure", async () => {
    const { CmsProvider, useWriteDocument } = await import("../../src/react/index.js");
    const services = createMockServices();
    (services.writeDocument as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("Write failed"),
    );

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useWriteDocument("test/doc"), { wrapper });

    await act(async () => {
      await result.current.mutate({ title: "New" });
    });

    expect(result.current.isPending).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.isError).toBe(true);
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error!.message).toBe("Write failed");
  });

  it("preserves BindingResolutionError when thrown by the port", async () => {
    const { CmsProvider, useWriteDocument } = await import("../../src/react/index.js");
    const { BindingResolutionError } = await import(
      "../../src/client/binding-resolution-error.js"
    );
    const services = createMockServices();
    const bindingError = new BindingResolutionError("WRITE_FAILED", {
      type: "document",
      path: "test/doc",
    }, new Error("underlying failure"));
    (services.writeDocument as ReturnType<typeof vi.fn>).mockRejectedValue(bindingError);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useWriteDocument("test/doc"), { wrapper });

    await act(async () => {
      await result.current.mutate({ data: "value" });
    });

    expect(result.current.isError).toBe(true);
    expect(result.current.error).toBe(bindingError);
    expect(result.current.error).toBeInstanceOf(BindingResolutionError);
  });

  it("reset() returns to idle state after success", async () => {
    const { CmsProvider, useWriteDocument } = await import("../../src/react/index.js");
    const services = createMockServices();
    (services.writeDocument as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useWriteDocument("test/doc"), { wrapper });

    await act(async () => {
      await result.current.mutate({ title: "New" });
    });
    expect(result.current.isSuccess).toBe(true);

    act(() => {
      result.current.reset();
    });

    expect(result.current.isPending).toBe(false);
    expect(result.current.isSuccess).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("supports repeated mutations (success after error)", async () => {
    const { CmsProvider, useWriteDocument } = await import("../../src/react/index.js");
    const services = createMockServices();
    const writeDoc = services.writeDocument as ReturnType<typeof vi.fn>;
    writeDoc.mockRejectedValueOnce(new Error("First fail"));
    writeDoc.mockResolvedValueOnce(undefined);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const { result } = renderHook(() => useWriteDocument("test/doc"), { wrapper });

    // First call fails
    await act(async () => {
      await result.current.mutate({ attempt: 1 });
    });
    expect(result.current.isError).toBe(true);

    // Second call succeeds
    await act(async () => {
      await result.current.mutate({ attempt: 2 });
    });
    expect(result.current.isSuccess).toBe(true);
    expect(result.current.isError).toBe(false);
    expect(result.current.error).toBeNull();
  });
});

describe("useBinding stale state on key change", () => {
  it("immediately resets to loading when binding changes (A→B)", async () => {
    const { CmsProvider, useBinding } = await import("../../src/react/index.js");
    const services = createMockServices();
    // Never resolves — we just want to observe the immediate state change
    (services.resolveBinding as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise(() => {}),
    );

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const bindingA = { type: "document" as const, path: "path/a", publicRead: true };
    const bindingB = { type: "document" as const, path: "path/b", publicRead: true };

    const { result, rerender } = renderHook(
      ({ binding }) => useBinding(binding),
      { wrapper, initialProps: { binding: bindingA as typeof bindingA | null } },
    );

    // Initial render: loading for A
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeNull();

    // Change to B: should immediately be in loading state (no stale data from A)
    rerender({ binding: bindingB });
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("immediately resets to empty when binding changes to null", async () => {
    const { CmsProvider, useBinding } = await import("../../src/react/index.js");
    const services = createMockServices();
    const mockData = { id: "doc1", title: "Test" };
    (services.resolveBinding as ReturnType<typeof vi.fn>).mockResolvedValue(mockData);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(CmsProvider, {
        tenant: MINIMAL_TENANT,
        services,
        environment: createMockEnvironment(),
        children,
      });

    const bindingA = { type: "document" as const, path: "path/a", publicRead: true };

    const { result, rerender } = renderHook(
      ({ binding }) => useBinding(binding),
      { wrapper, initialProps: { binding: bindingA as typeof bindingA | null } },
    );

    // Wait for resolution
    await vi.waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.data).toEqual(mockData);

    // Change to null: should immediately go to empty state
    rerender({ binding: null });
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
    expect(result.current.empty).toBe(true);
    expect(result.current.error).toBeNull();
  });
});
