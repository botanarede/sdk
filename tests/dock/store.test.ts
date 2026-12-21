import { describe, expect, it, vi } from "vitest";
import { createDockStore, DOCK_DEFAULT_HEIGHT } from "../../src/dock/index.js";

describe("createDockStore", () => {
  it("starts open at the default height", () => {
    const store = createDockStore();
    expect(store.get()).toMatchObject({
      open: true,
      minimized: false,
      maximized: false,
      heightPct: DOCK_DEFAULT_HEIGHT,
    });
  });

  it("accepts an initial state", () => {
    const store = createDockStore({ heightPct: 75, title: "Console" });
    expect(store.get().heightPct).toBe(75);
    expect(store.get().title).toBe("Console");
  });

  it("clamps setHeight to 50-100", () => {
    const store = createDockStore();
    store.setHeight(49);
    expect(store.get().heightPct).toBe(50);
    store.setHeight(101);
    expect(store.get().heightPct).toBe(100);
  });

  it("preserves fractional heights and restores the last non-maximum height", () => {
    const store = createDockStore();
    store.setHeight(74.6);
    expect(store.get().heightPct).toBe(74.6);
    store.maximize();
    expect(store.get().heightPct).toBe(100);
    expect(store.get().maximized).toBe(true);
    store.restore();
    expect(store.get().heightPct).toBe(74.6);
    expect(store.get().maximized).toBe(false);
  });

  it("presets the height through the same clamp", () => {
    const store = createDockStore();
    store.preset(50);
    expect(store.get().heightPct).toBe(50);
    store.preset(75);
    expect(store.get().heightPct).toBe(75);
    store.preset(100);
    expect(store.get().heightPct).toBe(100);
  });

  it("minimizes and restores without losing the height", () => {
    const store = createDockStore({ heightPct: 75 });
    store.minimize();
    expect(store.get().open).toBe(false);
    expect(store.get().minimized).toBe(true);
    store.restore();
    expect(store.get().open).toBe(true);
    expect(store.get().minimized).toBe(false);
    expect(store.get().heightPct).toBe(75);
  });

  it("opens from the minimized state", () => {
    const store = createDockStore({ open: false });
    expect(store.get().minimized).toBe(true);
    store.open();
    expect(store.get().open).toBe(true);
    expect(store.get().minimized).toBe(false);
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const store = createDockStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.setHeight(70);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ heightPct: 70 }));

    unsubscribe();
    store.setHeight(80);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("supports explicit unsubscribe and ignores no-op updates", () => {
    const store = createDockStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.unsubscribe(listener);

    store.setHeight(62);
    expect(listener).not.toHaveBeenCalled();

    const other = vi.fn();
    store.subscribe(other);
    store.setHeight(63);
    store.setHeight(63);
    expect(other).toHaveBeenCalledTimes(1);
  });
});
