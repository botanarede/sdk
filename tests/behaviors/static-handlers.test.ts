// @vitest-environment jsdom
/**
 * Static behaviour handlers: payload refusals, the collision error, the tab-sync
 * event and the DOM adapters, all with synthetic data. A refused payload is an
 * INVALID_PAYLOAD dispatch result, never a throw and never a silent no-op.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { dispatchBehavior, STATIC_BEHAVIOR_KINDS, TAB_SYNC_EVENT, TOAST_EVENT } from "../../src/behaviors/dispatch.js";
import {
  BehaviorHandlerCollisionError,
  STATIC_BEHAVIOR_HANDLERS,
  checkBehaviorConformance,
  createDomEvents,
  createDomNavigation,
  createDomScroll,
  createStaticBehaviorEnvironment,
  createStaticBehaviorHandlers,
  extendBehaviorHandlers,
  type BehaviorPorts,
} from "../../src/behaviors/static-handlers.js";

function fakePorts() {
  const calls: {
    assigned: string[];
    opened: string[];
    pushed: string[];
    scrolled: unknown[];
    focused: string[];
    emitted: unknown[];
  } = {
    assigned: [],
    opened: [],
    pushed: [],
    scrolled: [],
    focused: [],
    emitted: [],
  };
  const ports: BehaviorPorts = {
    navigation: {
      assign: (url) => calls.assigned.push(url),
      open: (url) => {
        calls.opened.push(url);
        return true;
      },
      pushHash: (hash) => calls.pushed.push(hash),
    },
    scroll: {
      scrollTo: (hash, options) => {
        calls.scrolled.push([hash, options.behavior]);
        return hash === "#target";
      },
      focus: (hash) => {
        calls.focused.push(hash);
        return true;
      },
    },
    events: {
      emit: (type, detail) => calls.emitted.push([type, detail]),
      on: () => () => undefined,
    },
  };
  return { ports, calls };
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("static handler registry", () => {
  it("covers exactly the static kinds and stays partial for undeclared kinds", () => {
    expect(Object.keys(STATIC_BEHAVIOR_HANDLERS).sort()).toEqual([...STATIC_BEHAVIOR_KINDS].sort());
    expect(STATIC_BEHAVIOR_HANDLERS["dialog-open"]).toBeUndefined();
    expect(STATIC_BEHAVIOR_HANDLERS["dialog-close"]).toBeUndefined();
    expect(STATIC_BEHAVIOR_HANDLERS["fullscreen-media"]).toBeUndefined();
  });

  it("extends with a new kind and refuses a collision", () => {
    const extended = extendBehaviorHandlers(STATIC_BEHAVIOR_HANDLERS, { "dialog-open": () => undefined });
    expect(typeof extended["dialog-open"]).toBe("function");
    expect(STATIC_BEHAVIOR_HANDLERS["dialog-open"]).toBeUndefined();
    expect(() => extendBehaviorHandlers(extended, { "dialog-open": () => undefined })).toThrow(
      BehaviorHandlerCollisionError,
    );
    expect(() => extendBehaviorHandlers(STATIC_BEHAVIOR_HANDLERS, { toast: () => undefined })).toThrow(/'toast'/);
  });
});

describe("route-navigate", () => {
  it("assigns the path prefixed with the base path exactly once", async () => {
    const { ports, calls } = fakePorts();
    const environment = createStaticBehaviorEnvironment(createStaticBehaviorHandlers(ports));
    await expect(
      dispatchBehavior({ kind: "route-navigate", path: "/radar/sample", basePath: "/preview/" }, environment),
    ).resolves.toEqual({ ok: true, kind: "route-navigate" });
    await dispatchBehavior(
      { kind: "route-navigate", path: "/preview/radar/sample", basePath: "/preview/" },
      environment,
    );
    await dispatchBehavior({ kind: "route-navigate", path: "/about" }, environment);
    expect(calls.assigned).toEqual(["/preview/radar/sample", "/preview/radar/sample", "/about"]);
  });

  it.each(["https://example.test/about", "//example.test/about", "javascript:alert(1)", "about", "/a b", "/\\evil"])(
    "refuses the cross-origin or malformed path %s as INVALID_PAYLOAD",
    async (path) => {
      const { ports, calls } = fakePorts();
      const environment = createStaticBehaviorEnvironment(createStaticBehaviorHandlers(ports));
      const result = await dispatchBehavior({ kind: "route-navigate", path }, environment);
      expect(result).toMatchObject({ ok: false, error: { kind: "route-navigate", code: "INVALID_PAYLOAD" } });
      expect(calls.assigned).toEqual([]);
    },
  );
});

describe("hash-navigate", () => {
  it("scrolls, pushes the hash, then focuses the target", async () => {
    const { ports, calls } = fakePorts();
    const environment = createStaticBehaviorEnvironment(createStaticBehaviorHandlers(ports));
    await expect(dispatchBehavior({ kind: "hash-navigate", hash: "#target" }, environment)).resolves.toEqual({
      ok: true,
      kind: "hash-navigate",
    });
    expect(calls.scrolled).toEqual([["#target", "smooth"]]);
    expect(calls.pushed).toEqual(["#target"]);
    expect(calls.focused).toEqual(["#target"]);
  });

  it.each(["target", "#", "#a b", "#missing"])("refuses %s as INVALID_PAYLOAD", async (hash) => {
    const { ports, calls } = fakePorts();
    const environment = createStaticBehaviorEnvironment(createStaticBehaviorHandlers(ports));
    const result = await dispatchBehavior({ kind: "hash-navigate", hash }, environment);
    expect(result).toMatchObject({ ok: false, error: { code: "INVALID_PAYLOAD" } });
    expect(calls.pushed).toEqual([]);
  });
});

describe("external-link", () => {
  it("opens http and https URLs through the navigation port", async () => {
    const { ports, calls } = fakePorts();
    const environment = createStaticBehaviorEnvironment(createStaticBehaviorHandlers(ports));
    await expect(
      dispatchBehavior({ kind: "external-link", url: "https://example.test/page" }, environment),
    ).resolves.toEqual({ ok: true, kind: "external-link" });
    expect(calls.opened).toEqual(["https://example.test/page"]);
  });

  it.each(["javascript:alert(1)", "data:text/html,hi", "mailto:a@example.test", "https://user:pass@example.test/"])(
    "refuses %s as INVALID_PAYLOAD",
    async (url) => {
      const { ports, calls } = fakePorts();
      const environment = createStaticBehaviorEnvironment(createStaticBehaviorHandlers(ports));
      const result = await dispatchBehavior({ kind: "external-link", url }, environment);
      expect(result).toMatchObject({ ok: false, error: { code: "INVALID_PAYLOAD" } });
      expect(calls.opened).toEqual([]);
    },
  );
});

describe("tab-sync and toast", () => {
  it("emits the document tab-sync event with the group and tab", async () => {
    const { ports, calls } = fakePorts();
    const environment = createStaticBehaviorEnvironment(createStaticBehaviorHandlers(ports));
    await expect(
      dispatchBehavior({ kind: "tab-sync", tabGroupId: "group-1", tabId: "two" }, environment),
    ).resolves.toEqual({ ok: true, kind: "tab-sync" });
    expect(calls.emitted).toEqual([[TAB_SYNC_EVENT, { tabGroupId: "group-1", tabId: "two" }]]);
    const refused = await dispatchBehavior({ kind: "tab-sync", tabGroupId: "", tabId: "two" }, environment);
    expect(refused).toMatchObject({ ok: false, error: { code: "INVALID_PAYLOAD" } });
  });

  it("emits the toast event and refuses an empty message", async () => {
    const { ports, calls } = fakePorts();
    const environment = createStaticBehaviorEnvironment(createStaticBehaviorHandlers(ports));
    await dispatchBehavior({ kind: "toast", message: "Saved.", severity: "success" }, environment);
    expect(calls.emitted).toEqual([[TOAST_EVENT, { message: "Saved.", severity: "success", duration: 5000 }]]);
    const refused = await dispatchBehavior({ kind: "toast", message: "  " }, environment);
    expect(refused).toMatchObject({ ok: false, error: { code: "INVALID_PAYLOAD" } });
  });
});

describe("DOM adapters", () => {
  it("opens external links with noopener and noreferrer", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(createDomNavigation(window).open("https://example.test/")).toBe(false);
    expect(open).toHaveBeenCalledWith("https://example.test/", "_blank", "noopener,noreferrer");
  });

  it("scrolls with behavior auto under reduced motion and focuses the target", () => {
    document.body.innerHTML = '<section id="target">Target</section>';
    const target = document.getElementById("target")!;
    const scrollIntoView = vi.fn();
    target.scrollIntoView = scrollIntoView;
    // jsdom has no matchMedia; define it so the reduced-motion read can be spied on.
    window.matchMedia ??= (() => ({ matches: false })) as never;
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    const scroll = createDomScroll(window);
    expect(scroll.scrollTo("#target", { behavior: "smooth" })).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto" });
    expect(scroll.focus("#target")).toBe(true);
    expect(document.activeElement).toBe(target);
    expect(scroll.scrollTo("#missing", { behavior: "smooth" })).toBe(false);
  });

  it("dispatches document events, unsubscribes, and renders a toast live region", () => {
    const events = createDomEvents(window);
    const seen: unknown[] = [];
    const off = events.on(TAB_SYNC_EVENT, (detail) => seen.push(detail));
    events.emit(TAB_SYNC_EVENT, { tabGroupId: "g", tabId: "t" });
    off();
    events.emit(TAB_SYNC_EVENT, { tabGroupId: "g", tabId: "u" });
    expect(seen).toEqual([{ tabGroupId: "g", tabId: "t" }]);

    events.emit(TOAST_EVENT, { message: "Saved.", severity: "success", duration: 60_000 });
    const toast = document.querySelector("[data-cms-toast]");
    expect(toast?.textContent).toBe("Saved.");
    expect(toast?.getAttribute("role")).toBe("status");
  });
});

describe("conformance check", () => {
  it("names every declared kind without a handler", () => {
    const result = checkBehaviorConformance({
      Alpha: { declaredBehaviors: ["toast", "dialog-open"] },
      Beta: { declaredBehaviors: ["fullscreen-media"] },
    });
    expect(result.ok).toBe(false);
    expect(result.declaredKinds).toEqual(["dialog-open", "fullscreen-media", "toast"]);
    expect(result.missing).toEqual([
      { component: "Alpha", kind: "dialog-open" },
      { component: "Beta", kind: "fullscreen-media" },
    ]);
    const extended = extendBehaviorHandlers(STATIC_BEHAVIOR_HANDLERS, {
      "dialog-open": () => undefined,
      "fullscreen-media": () => undefined,
    });
    expect(
      checkBehaviorConformance(
        { Alpha: { declaredBehaviors: ["dialog-open"] }, Beta: { declaredBehaviors: ["fullscreen-media"] } },
        extended,
      ).ok,
    ).toBe(true);
  });
});
