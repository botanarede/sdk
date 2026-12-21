import { describe, expect, it, vi } from "vitest";
import { createDockStore, DOCK_KEYMAP, handleDockKey } from "../../src/dock/index.js";

function separatorTarget() {
  return { getAttribute: (name: string) => (name === "data-dock-part" ? "separator" : null) };
}

describe("DOCK_KEYMAP", () => {
  it("maps the documented keys", () => {
    expect(DOCK_KEYMAP.End).toBe(100);
    expect(DOCK_KEYMAP.Home).toBe(50);
    expect(DOCK_KEYMAP.ArrowUp).toBe(5);
    expect(DOCK_KEYMAP.ArrowRight).toBe(5);
    expect(DOCK_KEYMAP.ArrowDown).toBe(-5);
    expect(DOCK_KEYMAP.ArrowLeft).toBe(-5);
    expect(DOCK_KEYMAP["Alt+Shift+M"]).toBe("maximize");
    expect(DOCK_KEYMAP["Alt+Shift+K"]).toBe("minimize");
  });
});

describe("handleDockKey", () => {
  it("sets End=100 and Home=50", () => {
    const store = createDockStore({ heightPct: 75 });
    expect(handleDockKey(store, { key: "End" })).toBe(true);
    expect(store.get().heightPct).toBe(100);
    expect(handleDockKey(store, { key: "Home" })).toBe(true);
    expect(store.get().heightPct).toBe(50);
  });

  it("moves the separator by 5 with arrows", () => {
    const store = createDockStore({ heightPct: 60 });
    handleDockKey(store, { key: "ArrowUp", target: separatorTarget() });
    expect(store.get().heightPct).toBe(65);
    handleDockKey(store, { key: "ArrowRight", target: separatorTarget() });
    expect(store.get().heightPct).toBe(70);
    handleDockKey(store, { key: "ArrowDown", target: separatorTarget() });
    expect(store.get().heightPct).toBe(65);
    handleDockKey(store, { key: "ArrowLeft", target: separatorTarget() });
    expect(store.get().heightPct).toBe(60);
  });

  it("ignores arrows outside the separator", () => {
    const store = createDockStore({ heightPct: 60 });
    const target = { getAttribute: () => null };
    expect(handleDockKey(store, { key: "ArrowUp", target })).toBe(false);
    expect(store.get().heightPct).toBe(60);
  });

  it("toggles maximize and restore with Alt+Shift+M", () => {
    const store = createDockStore({ heightPct: 70 });
    expect(handleDockKey(store, { key: "m", altKey: true, shiftKey: true })).toBe(true);
    expect(store.get().heightPct).toBe(100);
    expect(handleDockKey(store, { key: "M", altKey: true, shiftKey: true })).toBe(true);
    expect(store.get().heightPct).toBe(70);
  });

  it("toggles minimize and restore with Alt+Shift+K", () => {
    const store = createDockStore();
    expect(handleDockKey(store, { key: "k", altKey: true, shiftKey: true })).toBe(true);
    expect(store.get().open).toBe(false);
    expect(handleDockKey(store, { key: "k", altKey: true, shiftKey: true })).toBe(true);
    expect(store.get().open).toBe(true);
  });

  it("prevents the default action for handled keys", () => {
    const store = createDockStore();
    const preventDefault = vi.fn();
    handleDockKey(store, { key: "End", preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);

    const ignored = vi.fn();
    expect(handleDockKey(store, { key: "Tab", preventDefault: ignored })).toBe(false);
    expect(ignored).not.toHaveBeenCalled();
  });
});
