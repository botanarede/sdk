/**
 * Tests for behavior dispatch.
 *
 * Verifies:
 * - All 8 behavior kinds dispatch successfully with typed results
 * - Invalid payloads, unsupported kinds, and environment failures
 *   return discriminated failure results without throwing
 * - Determinism and stability of error context
 * - Exception safety, prototype rejection, payload isolation, stable context
 */
import { describe, it, expect, vi } from "vitest";
import {
  dispatchBehavior,
  type BehaviorEnvironment,
  type BehaviorPayload,
  type RouteNavigatePayload,
  type HashNavigatePayload,
  type ExternalLinkPayload,
  type DialogOpenPayload,
  type DialogClosePayload,
  type TabSyncPayload,
  type ToastPayload,
  type FullscreenMediaPayload,
} from "../../src/behaviors/index.js";

// ---------------------------------------------------------------------------
// Successful dispatch for all 8 behavior kinds
// ---------------------------------------------------------------------------

describe("dispatchBehavior — success paths", () => {
  it("dispatches route-navigate and returns typed success", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "route-navigate": handler };
    const payload: RouteNavigatePayload = { kind: "route-navigate", path: "/home" };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "route-navigate" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatches hash-navigate and returns typed success", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "hash-navigate": handler };
    const payload: HashNavigatePayload = { kind: "hash-navigate", hash: "#section" };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "hash-navigate" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatches external-link and returns typed success", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "external-link": handler };
    const payload: ExternalLinkPayload = {
      kind: "external-link",
      url: "https://example.com",
      target: "_blank",
    };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "external-link" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatches dialog-open and returns typed success", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "dialog-open": handler };
    const payload: DialogOpenPayload = {
      kind: "dialog-open",
      dialogId: "contact-form",
      data: { source: "header" },
    };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "dialog-open" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatches dialog-close and returns typed success", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "dialog-close": handler };
    const payload: DialogClosePayload = { kind: "dialog-close", dialogId: "contact-form" };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "dialog-close" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatches dialog-close without dialogId (close current)", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "dialog-close": handler };
    const payload: DialogClosePayload = { kind: "dialog-close" };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "dialog-close" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatches tab-sync and returns typed success", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "tab-sync": handler };
    const payload: TabSyncPayload = {
      kind: "tab-sync",
      tabGroupId: "main-tabs",
      tabId: "info",
    };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "tab-sync" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatches toast and returns typed success", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { toast: handler };
    const payload: ToastPayload = {
      kind: "toast",
      message: "Saved!",
      severity: "success",
      duration: 3000,
    };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "toast" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("dispatches fullscreen-media and returns typed success", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "fullscreen-media": handler };
    const payload: FullscreenMediaPayload = {
      kind: "fullscreen-media",
      mediaUrl: "/images/hero.jpg",
      mediaType: "image",
      alt: "Hero banner",
    };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "fullscreen-media" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("handles async environment handlers", async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const env: BehaviorEnvironment = { toast: handler };
    const payload: ToastPayload = { kind: "toast", message: "Async!" };

    const result = await dispatchBehavior(payload, env);

    expect(result).toEqual({ ok: true, kind: "toast" });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// Failure paths — invalid payloads, unsupported kinds, env failures
// ---------------------------------------------------------------------------

describe("dispatchBehavior — failure paths", () => {
  it("returns INVALID_PAYLOAD for null payload", async () => {
    const env: BehaviorEnvironment = {};
    const result = await dispatchBehavior(null as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_PAYLOAD");
      expect(result.error.kind).toBe("unknown");
      expect(result.error.message).toContain("null");
    }
  });

  it("returns INVALID_PAYLOAD for undefined payload", async () => {
    const env: BehaviorEnvironment = {};
    const result = await dispatchBehavior(undefined as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_PAYLOAD");
    }
  });

  it("returns INVALID_PAYLOAD for non-object payload", async () => {
    const env: BehaviorEnvironment = {};
    const result = await dispatchBehavior("not-an-object" as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_PAYLOAD");
    }
  });

  it("returns INVALID_PAYLOAD for payload without kind field", async () => {
    const env: BehaviorEnvironment = {};
    const result = await dispatchBehavior({ path: "/test" } as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_PAYLOAD");
      expect(result.error.message).toContain("kind");
    }
  });

  it("returns UNSUPPORTED_KIND for unrecognized kind", async () => {
    const env: BehaviorEnvironment = {};
    const result = await dispatchBehavior({ kind: "teleport" } as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("UNSUPPORTED_KIND");
      expect(result.error.kind).toBe("teleport");
      expect(result.error.message).toContain("teleport");
    }
  });

  it("returns UNSUPPORTED_KIND when environment lacks handler for valid kind", async () => {
    const env: BehaviorEnvironment = {};
    const payload: RouteNavigatePayload = { kind: "route-navigate", path: "/" };

    const result = await dispatchBehavior(payload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("UNSUPPORTED_KIND");
      expect(result.error.kind).toBe("route-navigate");
      expect(result.error.message).toContain("route-navigate");
    }
  });

  it("returns UNSUPPORTED_KIND for each valid kind without handler", async () => {
    const env: BehaviorEnvironment = {};
    const kinds = [
      "route-navigate",
      "hash-navigate",
      "external-link",
      "dialog-open",
      "dialog-close",
      "tab-sync",
      "toast",
      "fullscreen-media",
    ] as const;

    for (const kind of kinds) {
      // Use minimal valid payloads for validation to pass
      let payload: unknown;
      switch (kind) {
        case "route-navigate":
          payload = { kind, path: "/x" };
          break;
        case "hash-navigate":
          payload = { kind, hash: "#x" };
          break;
        case "external-link":
          payload = { kind, url: "http://x" };
          break;
        case "dialog-open":
          payload = { kind, dialogId: "x" };
          break;
        case "dialog-close":
          payload = { kind };
          break;
        case "tab-sync":
          payload = { kind, tabGroupId: "g", tabId: "t" };
          break;
        case "toast":
          payload = { kind, message: "m" };
          break;
        case "fullscreen-media":
          payload = { kind, mediaUrl: "/m.jpg" };
          break;
      }
      const result = await dispatchBehavior(payload as BehaviorPayload, env);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("UNSUPPORTED_KIND");
        expect(result.error.kind).toBe(kind);
      }
    }
  });

  it("returns ENVIRONMENT_FAILURE when handler throws an Error", async () => {
    const thrownError = new Error("Network failure");
    const env: BehaviorEnvironment = {
      toast: () => {
        throw thrownError;
      },
    };
    const payload: ToastPayload = { kind: "toast", message: "test" };

    const result = await dispatchBehavior(payload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("ENVIRONMENT_FAILURE");
      expect(result.error.kind).toBe("toast");
      // The message is deterministic, not dependent on cause.message
      expect(result.error.message).toBe("Environment handler for 'toast' failed.");
      expect(result.error.cause).toBe(thrownError);
    }
  });

  it("returns ENVIRONMENT_FAILURE when handler throws non-Error value", async () => {
    const env: BehaviorEnvironment = {
      "dialog-open": () => {
        throw "string-error";
      },
    };
    const payload: DialogOpenPayload = { kind: "dialog-open", dialogId: "x" };

    const result = await dispatchBehavior(payload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("ENVIRONMENT_FAILURE");
      expect(result.error.kind).toBe("dialog-open");
      expect(result.error.message).toBe("Environment handler for 'dialog-open' failed.");
      expect(result.error.cause).toBe("string-error");
    }
  });

  it("returns ENVIRONMENT_FAILURE when async handler rejects", async () => {
    const rejectionError = new Error("Async rejection");
    const env: BehaviorEnvironment = {
      "external-link": async () => {
        throw rejectionError;
      },
    };
    const payload: ExternalLinkPayload = { kind: "external-link", url: "http://x.com" };

    const result = await dispatchBehavior(payload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("ENVIRONMENT_FAILURE");
      expect(result.error.cause).toBe(rejectionError);
    }
  });

  it("never throws — always returns a result", async () => {
    const env: BehaviorEnvironment = {
      toast: () => {
        throw new TypeError("kaboom");
      },
    };
    const payload: ToastPayload = { kind: "toast", message: "x" };

    // Should not throw — just resolve to failure
    const result = await dispatchBehavior(payload, env);
    expect(result.ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Strict runtime payload validation (VALIDATION_FAILED)
// ---------------------------------------------------------------------------

describe("dispatchBehavior — strict payload validation", () => {
  it("returns VALIDATION_FAILED for route-navigate missing path", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "route-navigate": handler };
    const result = await dispatchBehavior({ kind: "route-navigate" } as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_FAILED");
      expect(result.error.kind).toBe("route-navigate");
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_FAILED for toast missing message", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { toast: handler };
    const result = await dispatchBehavior({ kind: "toast" } as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_FAILED");
      expect(result.error.kind).toBe("toast");
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_FAILED for tab-sync missing tabGroupId", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "tab-sync": handler };
    const result = await dispatchBehavior({ kind: "tab-sync", tabId: "t1" } as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_FAILED");
      expect(result.error.kind).toBe("tab-sync");
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_FAILED for dialog-open missing dialogId", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "dialog-open": handler };
    const result = await dispatchBehavior({ kind: "dialog-open" } as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_FAILED");
      expect(result.error.kind).toBe("dialog-open");
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_FAILED for fullscreen-media missing mediaUrl", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "fullscreen-media": handler };
    const result = await dispatchBehavior({ kind: "fullscreen-media" } as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_FAILED");
      expect(result.error.kind).toBe("fullscreen-media");
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_FAILED for external-link with non-string url", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "external-link": handler };
    const result = await dispatchBehavior({ kind: "external-link", url: 123 } as unknown as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_FAILED");
      expect(result.error.kind).toBe("external-link");
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns VALIDATION_FAILED for toast with invalid severity enum", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { toast: handler };
    const result = await dispatchBehavior(
      { kind: "toast", message: "hi", severity: "critical" } as unknown as BehaviorPayload,
      env,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_FAILED");
      expect(result.error.kind).toBe("toast");
    }
    expect(handler).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Exception-safe dispatch path
// ---------------------------------------------------------------------------

describe("dispatchBehavior — exception safety", () => {
  it("returns failure for null environment", async () => {
    const payload: ToastPayload = { kind: "toast", message: "m" };
    const result = await dispatchBehavior(payload, null as unknown as BehaviorEnvironment);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("ENVIRONMENT_FAILURE");
    }
  });

  it("returns failure when environment property accessor throws", async () => {
    const payload: ToastPayload = { kind: "toast", message: "test" };
    const env = Object.create(null);
    Object.defineProperty(env, "toast", {
      get() {
        throw new Error("getter trap");
      },
      enumerable: true,
      configurable: true,
    });
    // Object.hasOwn must still work (it checks property descriptor existence)
    // We need to make hasOwn think it exists — defineProperty does that
    const result = await dispatchBehavior(payload, env as BehaviorEnvironment);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("ENVIRONMENT_FAILURE");
      expect(result.error.kind).toBe("toast");
    }
  });

  it("returns failure when cause.toString() is hostile", async () => {
    const hostileCause = {
      get message(): string {
        throw new Error("hostile message");
      },
      toString() {
        throw new Error("hostile toString");
      },
    };
    const env: BehaviorEnvironment = {
      toast: () => {
        throw hostileCause;
      },
    };
    const payload: ToastPayload = { kind: "toast", message: "x" };

    const result = await dispatchBehavior(payload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("ENVIRONMENT_FAILURE");
      expect(result.error.kind).toBe("toast");
      // Stable message, never derived from cause
      expect(result.error.message).toBe("Environment handler for 'toast' failed.");
    }
  });
});

// ---------------------------------------------------------------------------
// Reject inherited prototype properties
// ---------------------------------------------------------------------------

describe("dispatchBehavior — prototype property rejection", () => {
  it("rejects payload with kind inherited from prototype", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { toast: handler };
    const proto = { kind: "toast", message: "inherited" };
    const payload = Object.create(proto);
    // payload has no own 'kind' — it's inherited

    const result = await dispatchBehavior(payload as BehaviorPayload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("INVALID_PAYLOAD");
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects environment with capability inherited from prototype", async () => {
    const handler = vi.fn();
    const proto = { toast: handler };
    const env = Object.create(proto) as BehaviorEnvironment;
    // env has no own 'toast' — it's inherited from prototype
    const payload: ToastPayload = { kind: "toast", message: "test" };

    const result = await dispatchBehavior(payload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("UNSUPPORTED_KIND");
      expect(result.error.kind).toBe("toast");
    }
    expect(handler).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Deep-copy payload before passing to handler
// ---------------------------------------------------------------------------

describe("dispatchBehavior — payload isolation", () => {
  it("handler mutation does not affect caller payload", async () => {
    const handler = vi.fn((p: DialogOpenPayload) => {
      // Attempt to mutate the received payload
      (p as { dialogId: string }).dialogId = "MUTATED";
      (p as { data?: Record<string, unknown> }).data = { hacked: true };
    });
    const env: BehaviorEnvironment = { "dialog-open": handler };
    const originalPayload: DialogOpenPayload = {
      kind: "dialog-open",
      dialogId: "original-id",
      data: { key: "value" },
    };

    const result = await dispatchBehavior(originalPayload, env);

    expect(result.ok).toBe(true);
    // Caller's original payload must be unchanged
    expect(originalPayload.dialogId).toBe("original-id");
    expect(originalPayload.data).toEqual({ key: "value" });
  });
});

// ---------------------------------------------------------------------------
// Stable error context independent of cause text
// ---------------------------------------------------------------------------

describe("dispatchBehavior — deterministic error context", () => {
  it("repeated calls with different Error instances produce identical stable context", async () => {
    const env: BehaviorEnvironment = {
      toast: () => {
        throw new Error("random-" + Math.random());
      },
    };
    const payload: ToastPayload = { kind: "toast", message: "m" };

    const r1 = await dispatchBehavior(payload, env);
    const r2 = await dispatchBehavior(payload, env);

    expect(r1.ok).toBe(false);
    expect(r2.ok).toBe(false);
    if (!r1.ok && !r2.ok) {
      // Stable fields must be identical regardless of different cause instances
      expect(r1.error.code).toBe(r2.error.code);
      expect(r1.error.kind).toBe(r2.error.kind);
      expect(r1.error.message).toBe(r2.error.message);
      // But cause references are different (different Error objects)
      expect(r1.error.cause).not.toBe(r2.error.cause);
    }
  });

  it("error context message does not contain cause.message text", async () => {
    const specificMessage = "VERY_SPECIFIC_ERROR_TEXT_12345";
    const env: BehaviorEnvironment = {
      "external-link": () => {
        throw new Error(specificMessage);
      },
    };
    const payload: ExternalLinkPayload = { kind: "external-link", url: "http://x" };

    const result = await dispatchBehavior(payload, env);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      // The stable message must NOT embed the cause's message
      expect(result.error.message).not.toContain(specificMessage);
      // But the cause is available for debugging
      expect((result.error.cause as Error).message).toBe(specificMessage);
    }
  });
});

// ---------------------------------------------------------------------------
// Determinism and stability (original tests)
// ---------------------------------------------------------------------------

describe("dispatchBehavior — determinism and stability", () => {
  it("produces identical failure results for identical inputs", async () => {
    const env: BehaviorEnvironment = {};
    const payload: RouteNavigatePayload = { kind: "route-navigate", path: "/test" };

    const r1 = await dispatchBehavior(payload, env);
    const r2 = await dispatchBehavior(payload, env);

    expect(r1).toEqual(r2);
  });

  it("produces identical success results for identical inputs", async () => {
    const handler = vi.fn();
    const env: BehaviorEnvironment = { "tab-sync": handler };
    const payload: TabSyncPayload = {
      kind: "tab-sync",
      tabGroupId: "g1",
      tabId: "t1",
    };

    const r1 = await dispatchBehavior(payload, env);
    const r2 = await dispatchBehavior(payload, env);

    expect(r1).toEqual(r2);
  });

  it("error context structure is stable across calls", async () => {
    const error = new Error("stable");
    const env: BehaviorEnvironment = {
      toast: () => {
        throw error;
      },
    };
    const payload: ToastPayload = { kind: "toast", message: "m" };

    const r1 = await dispatchBehavior(payload, env);
    const r2 = await dispatchBehavior(payload, env);

    // Same structure
    expect(r1.ok).toBe(false);
    expect(r2.ok).toBe(false);
    if (!r1.ok && !r2.ok) {
      expect(r1.error.code).toBe(r2.error.code);
      expect(r1.error.kind).toBe(r2.error.kind);
      expect(r1.error.message).toBe(r2.error.message);
    }
  });
});
