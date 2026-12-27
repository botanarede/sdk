/**
 * The attestation port, its development and App Check adapters, and how a page picks one. No network: the App Check
 * modules and `fetch` are fakes. Key-shaped values are built at run time.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ATTESTATION_CONTRACT_VERSION,
  AttestationConfigSchema,
  AttestationResultSchema,
  devAttestation,
  type AttestationProvider,
} from "../../src/attestation/index.js";
import { createAppCheckAttestation, type AppCheckModules } from "../../src/attestation/app-check/index.js";
import { pageApi } from "../../src/render/browser/page-api.js";
import { INERT_API } from "../../src/render/inert-api.js";

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(globalThis, "FIREBASE_APPCHECK_DEBUG_TOKEN");
});

const CONFIG = {
  provider: "app-check" as const,
  siteKey: ["site", "key", "1"].join("-"),
  apiKey: ["api", "key", "1"].join("-"),
  projectId: "proj-a1",
  appId: ["app", "1"].join("-"),
};

function fakeModules(overrides: Partial<AppCheckModules["appCheck"]> = {}) {
  const appCheck = {
    ReCaptchaEnterpriseProvider: vi.fn(function Provider() {}) as unknown as new (siteKey: string) => unknown,
    initializeAppCheck: vi.fn(() => "instance"),
    getToken: vi.fn(async () => ({ token: "standard" })),
    getLimitedUseToken: vi.fn(async () => ({ token: "limited" })),
    ...overrides,
  };
  const app = { initializeApp: vi.fn(() => "app") };
  return { app, appCheck };
}

describe("attestation port", () => {
  const failing: AttestationProvider = {
    id: "fake",
    contractVersion: ATTESTATION_CONTRACT_VERSION,
    token: async () => ({ ok: false, reason: "token_failed" }),
  };

  it.each([devAttestation, failing])("the $id adapter resolves a strict result", async (provider) => {
    for (const kind of ["read", "write"] as const) {
      expect(AttestationResultSchema.safeParse(await provider.token({ kind })).success).toBe(true);
    }
  });

  it("refuses extra keys, unknown reasons and empty tokens", () => {
    for (const result of [
      { ok: true, token: "t", reason: "load_failed" },
      { ok: false, reason: "other" },
      { ok: true, token: "" },
    ]) {
      expect(AttestationResultSchema.safeParse(result).success).toBe(false);
    }
  });

  it("accepts the full App Check configuration only", () => {
    expect(AttestationConfigSchema.safeParse(CONFIG).success).toBe(true);
    for (const config of [
      { ...CONFIG, appId: undefined },
      { ...CONFIG, provider: "other" },
      { ...CONFIG, debugToken: "x" },
    ]) {
      expect(AttestationConfigSchema.safeParse(config).success).toBe(false);
    }
  });
});

describe("App Check adapter", () => {
  it("reads with a standard token, writes with a limited-use one, and loads once", async () => {
    const modules = fakeModules();
    const load = vi.fn(async () => modules);
    const adapter = createAppCheckAttestation(CONFIG, { hostname: "tenant-a.example", load });

    expect(load).not.toHaveBeenCalled();
    await expect(adapter.token({ kind: "read" })).resolves.toEqual({ ok: true, token: "standard" });
    await expect(adapter.token({ kind: "write" })).resolves.toEqual({ ok: true, token: "limited" });
    await expect(adapter.token({ kind: "write" })).resolves.toEqual({ ok: true, token: "limited" });

    expect(load).toHaveBeenCalledTimes(1);
    expect(modules.appCheck.getToken).toHaveBeenCalledTimes(1);
    expect(modules.appCheck.getLimitedUseToken).toHaveBeenCalledTimes(2);
    expect(modules.app.initializeApp).toHaveBeenCalledWith(
      { apiKey: CONFIG.apiKey, projectId: "proj-a1", appId: CONFIG.appId },
      "botanarede-attestation",
    );
    expect(modules.appCheck.ReCaptchaEnterpriseProvider).toHaveBeenCalledWith(CONFIG.siteKey);
    expect(modules.appCheck.initializeAppCheck).toHaveBeenCalledWith(
      "app",
      expect.objectContaining({ isTokenAutoRefreshEnabled: false }),
    );
  });

  it("forgets a rejected load and tries again on the next call", async () => {
    const load = vi
      .fn<() => Promise<AppCheckModules>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(fakeModules());
    const adapter = createAppCheckAttestation(CONFIG, { hostname: "tenant-a.example", load });

    await expect(adapter.token({ kind: "read" })).resolves.toEqual({ ok: false, reason: "load_failed" });
    await expect(adapter.token({ kind: "read" })).resolves.toEqual({ ok: true, token: "standard" });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("returns a fixed reason, with no error or token text, when the provider fails", async () => {
    const secret = ["leaked", "value"].join("-");
    const modules = fakeModules({
      getToken: async () => {
        throw new Error(secret);
      },
      getLimitedUseToken: async () => ({ token: "" }),
    });
    const adapter = createAppCheckAttestation(CONFIG, { hostname: "tenant-a.example", load: async () => modules });

    for (const kind of ["read", "write"] as const) {
      await expect(adapter.token({ kind })).resolves.toStrictEqual({ ok: false, reason: "token_failed" });
    }
  });

  it.each([
    ["localhost", true],
    ["127.0.0.1", true],
    ["shop.localhost", true],
    ["tenant-a.example", false],
    ["localhost.tenant-a.example", false],
  ])("turns debug mode on for %s: %s", async (hostname, debug) => {
    const adapter = createAppCheckAttestation(CONFIG, { hostname, load: async () => fakeModules() });
    await adapter.token({ kind: "read" });

    expect((globalThis as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN).toBe(debug ? true : undefined);
  });
});

describe("the page's provider", () => {
  const apiHeaders = { attestation: "x-test-attestation", tenantHost: "x-test-tenant-host" };
  const location = { origin: "https://tenant-a.example", hostname: "tenant-a.example" };

  function stubFetch() {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchFn);
    return fetchFn;
  }

  const sentAttestation = (fetchFn: ReturnType<typeof stubFetch>) =>
    (fetchFn.mock.calls[0]?.[1]?.headers as Record<string, string>)[apiHeaders.attestation];

  const adapterLoader = () =>
    vi.fn(async () => ({
      createAppCheckAttestation: () => ({
        id: "fake",
        contractVersion: 1,
        token: async () => ({ ok: true as const, token: "from-adapter" }),
      }),
    }));

  it("uses the development adapter without a configuration", async () => {
    const fetchFn = stubFetch();
    const load = adapterLoader();
    await pageApi({ apiHeaders }, location, load).formDefinition("contact");

    expect(sentAttestation(fetchFn)).toBe("local-browser");
    expect(load).not.toHaveBeenCalled();
  });

  it("loads the App Check adapter on the first call only, not with the page", async () => {
    const fetchFn = stubFetch();
    const load = adapterLoader();
    const api = pageApi({ apiHeaders, attestation: CONFIG }, location, load);
    expect(load).not.toHaveBeenCalled();

    await api.formDefinition("contact");
    await api.formDefinition("contact");

    expect(sentAttestation(fetchFn)).toBe("from-adapter");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("makes no call without a token, and loads the adapter again after a failed load", async () => {
    const fetchFn = stubFetch();
    const working = adapterLoader();
    const load = vi.fn(working).mockRejectedValueOnce(new Error("chunk failed"));
    const api = pageApi({ apiHeaders, attestation: CONFIG }, location, load);

    await expect(api.submitForm("contact", {})).rejects.toThrow("The form could not be sent");
    expect(fetchFn).not.toHaveBeenCalled();
    await api.formDefinition("contact");
    expect(sentAttestation(fetchFn)).toBe("from-adapter");
  });

  it.each([
    ["partial", { provider: "app-check", siteKey: "s" }],
    ["unknown provider", { ...CONFIG, provider: "other" }],
  ])("is inert for a %s configuration", (_name, attestation) => {
    const load = adapterLoader();

    expect(pageApi({ apiHeaders, attestation: attestation as never }, location, load)).toBe(INERT_API);
    expect(load).not.toHaveBeenCalled();
  });
});
