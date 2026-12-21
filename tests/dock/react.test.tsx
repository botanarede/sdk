// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { createDockStore } from "../../src/dock/index.js";
import { DockShell, useDockStore } from "../../src/dock/react/index.js";

afterEach(cleanup);

describe("DockShell", () => {
  it("renders the structure and ARIA state", () => {
    const store = createDockStore({ heightPct: 75, title: "Test console" });
    render(<DockShell store={store} />);

    expect(screen.getByRole("separator").getAttribute("aria-valuenow")).toBe("75");
    expect(screen.getByRole("separator").getAttribute("aria-valuemin")).toBe("50");
    expect(screen.getByRole("separator").getAttribute("aria-valuemax")).toBe("100");
    expect(screen.getByText("75%")).toBeTruthy();
    expect(screen.getByLabelText("Test console")).toBeTruthy();
  });

  it("handles separator keyboard resizing", () => {
    const store = createDockStore({ heightPct: 60 });
    render(<DockShell store={store} />);
    const separator = screen.getByRole("separator");

    fireEvent.keyDown(separator, { key: "End" });
    expect(separator.getAttribute("aria-valuenow")).toBe("100");
    fireEvent.keyDown(separator, { key: "Home" });
    expect(separator.getAttribute("aria-valuenow")).toBe("50");
    fireEvent.keyDown(separator, { key: "ArrowUp" });
    expect(separator.getAttribute("aria-valuenow")).toBe("55");
    fireEvent.keyDown(separator, { key: "ArrowDown" });
    expect(separator.getAttribute("aria-valuenow")).toBe("50");
  });

  it("handles the Alt+Shift+M and Alt+Shift+K shortcuts", () => {
    const store = createDockStore({ heightPct: 70 });
    render(<DockShell store={store} />);

    fireEvent.keyDown(screen.getByRole("separator"), { key: "m", altKey: true, shiftKey: true });
    expect(store.get().heightPct).toBe(100);
    fireEvent.keyDown(screen.getByRole("separator"), { key: "M", altKey: true, shiftKey: true });
    expect(store.get().heightPct).toBe(70);

    fireEvent.keyDown(screen.getByRole("separator"), { key: "k", altKey: true, shiftKey: true });
    expect(store.get().minimized).toBe(true);
    const dock = document.querySelector('[data-dock-part="dock"]');
    expect(dock).not.toBeNull();
    fireEvent.keyDown(dock as Element, { key: "k", altKey: true, shiftKey: true });
    expect(store.get().minimized).toBe(false);
  });

  it("minimizes, restores and maximizes through buttons", () => {
    const store = createDockStore({ heightPct: 70 });
    render(<DockShell store={store} />);

    fireEvent.click(screen.getByRole("button", { name: "Minimize dock" }));
    expect(store.get().minimized).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Restore dock" }));
    expect(store.get().minimized).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Maximize dock" }));
    expect(store.get().heightPct).toBe(100);
    fireEvent.click(screen.getByRole("button", { name: "Restore dock" }));
    expect(store.get().heightPct).toBe(70);
  });

  it("toggles maximize on separator double click", () => {
    const store = createDockStore({ heightPct: 70 });
    render(<DockShell store={store} />);
    fireEvent.doubleClick(screen.getByRole("separator"));
    expect(store.get().heightPct).toBe(100);
    fireEvent.doubleClick(screen.getByRole("separator"));
    expect(store.get().heightPct).toBe(70);
  });

  it("renders no style literal", () => {
    const store = createDockStore({ title: "<script>alert(1)</script>" });
    const html = renderToStaticMarkup(<DockShell store={store} />);
    expect(html).not.toContain("style=");
    expect(html).not.toContain("<style");
    expect(html).not.toContain("<script>");
    expect(html).toContain("data-dock-part");
  });
});

describe("useDockStore", () => {
  it("subscribes to the external store", () => {
    const store = createDockStore();
    const { result } = renderHook(() => useDockStore(store));
    expect(result.current.heightPct).toBe(62);

    act(() => store.setHeight(80));
    expect(result.current.heightPct).toBe(80);
  });
});
