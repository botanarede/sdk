/**
 * Root entry behavior exports.
 *
 * Verifies that all behavior dispatch types and the dispatch function
 * are accessible through the root entry point (src/core/index.ts).
 */
import { describe, it, expect } from "vitest";
import {
  dispatchBehavior,
} from "../../src/core/index.js";
import type {
  RouteNavigatePayload,
  HashNavigatePayload,
  ExternalLinkPayload,
  DialogOpenPayload,
  DialogClosePayload,
  TabSyncPayload,
  ToastPayload,
  FullscreenMediaPayload,
  BehaviorPayload,
  BehaviorDispatchErrorContext,
  BehaviorDispatchErrorCode,
  BehaviorDispatchSuccess,
  BehaviorDispatchFailure,
  BehaviorDispatchResult,
  BehaviorEnvironment,
} from "../../src/core/index.js";

describe("root entry — behavior dispatch exports", () => {
  it("exports dispatchBehavior as a function", () => {
    expect(typeof dispatchBehavior).toBe("function");
  });

  it("type-checks all payload types through root", () => {
    // Compile-time verification — if this compiles, types are exported
    const payloads: BehaviorPayload[] = [
      { kind: "route-navigate", path: "/" } satisfies RouteNavigatePayload,
      { kind: "hash-navigate", hash: "#a" } satisfies HashNavigatePayload,
      { kind: "external-link", url: "http://x" } satisfies ExternalLinkPayload,
      { kind: "dialog-open", dialogId: "d" } satisfies DialogOpenPayload,
      { kind: "dialog-close" } satisfies DialogClosePayload,
      { kind: "tab-sync", tabGroupId: "g", tabId: "t" } satisfies TabSyncPayload,
      { kind: "toast", message: "m" } satisfies ToastPayload,
      { kind: "fullscreen-media", mediaUrl: "/img.jpg" } satisfies FullscreenMediaPayload,
    ];
    expect(payloads).toHaveLength(8);
  });

  it("type-checks result discriminated union through root", () => {
    const success: BehaviorDispatchSuccess = { ok: true, kind: "toast" };
    const failure: BehaviorDispatchFailure = {
      ok: false,
      error: { kind: "toast", code: "ENVIRONMENT_FAILURE", message: "test" },
    };
    const result: BehaviorDispatchResult = success;
    expect(result.ok).toBe(true);

    const failResult: BehaviorDispatchResult = failure;
    expect(failResult.ok).toBe(false);
  });

  it("type-checks BehaviorEnvironment through root", () => {
    const env: BehaviorEnvironment = {
      "route-navigate": () => {},
      toast: async () => {},
    };
    expect(env).toBeDefined();
  });

  it("type-checks BehaviorDispatchErrorContext and ErrorCode through root", () => {
    const ctx: BehaviorDispatchErrorContext = {
      kind: "toast",
      code: "INVALID_PAYLOAD",
      message: "msg",
    };
    const code: BehaviorDispatchErrorCode = "UNSUPPORTED_KIND";
    expect(ctx.code).toBe("INVALID_PAYLOAD");
    expect(code).toBe("UNSUPPORTED_KIND");
  });
});
