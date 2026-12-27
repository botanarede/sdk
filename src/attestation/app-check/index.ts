/**
 * `@botanarede/sdk/attestation/app-check`: the App Check adapter of the attestation port, with the reCAPTCHA
 * Enterprise provider. `firebase` is an optional peer, loaded by dynamic import on the first token request only.
 */
import {
  ATTESTATION_CONTRACT_VERSION,
  type AttestationConfig,
  type AttestationProvider,
  type AttestationResult,
} from "../port.js";

export type AppCheckConfig = Extract<AttestationConfig, { provider: "app-check" }>;

/** The parts of `firebase/app` and `firebase/app-check` the adapter uses, so its types load without `firebase`. */
export interface AppCheckModules {
  readonly app: {
    initializeApp(
      options: { readonly apiKey: string; readonly projectId: string; readonly appId: string },
      name: string,
    ): unknown;
  };
  readonly appCheck: {
    readonly ReCaptchaEnterpriseProvider: new (siteKey: string) => unknown;
    initializeAppCheck(
      app: unknown,
      options: { readonly provider: unknown; readonly isTokenAutoRefreshEnabled: boolean },
    ): unknown;
    getToken(appCheck: unknown): Promise<{ readonly token: string }>;
    getLimitedUseToken(appCheck: unknown): Promise<{ readonly token: string }>;
  };
}

export interface AppCheckAttestationOptions {
  /** The page's hostname (default: `location.hostname`). A local one turns the provider's debug mode on. */
  readonly hostname?: string;
  /** Module loader (tests). */
  readonly load?: () => Promise<AppCheckModules>;
}

const APP_NAME = "botanarede-attestation";

const loadFirebase = async (): Promise<AppCheckModules> => {
  const [app, appCheck] = await Promise.all([import("firebase/app"), import("firebase/app-check")]);
  return { app, appCheck } as unknown as AppCheckModules;
};

function isLocalHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost");
}

export function createAppCheckAttestation(
  config: AppCheckConfig,
  options: AppCheckAttestationOptions = {},
): AttestationProvider {
  const hostname = options.hostname ?? (globalThis as { location?: { hostname?: string } }).location?.hostname ?? "";
  const load = options.load ?? loadFirebase;

  async function start() {
    const { app, appCheck } = await load();
    // Debug mode makes the provider generate and print its own debug token; no token is ever written here.
    if (isLocalHostname(hostname)) Object.assign(globalThis, { FIREBASE_APPCHECK_DEBUG_TOKEN: true });
    const { apiKey, projectId, appId, siteKey } = config;
    const instance = appCheck.initializeAppCheck(app.initializeApp({ apiKey, projectId, appId }, APP_NAME), {
      provider: new appCheck.ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: false,
    });
    return { sdk: appCheck, instance };
  }

  // One load for every call; a failed one is forgotten, so the next call tries again.
  let session: ReturnType<typeof start> | undefined;
  const open = () =>
    (session ??= start().catch((error: unknown) => {
      session = undefined;
      throw error;
    }));

  return Object.freeze({
    id: config.provider,
    contractVersion: ATTESTATION_CONTRACT_VERSION,
    async token({ kind }): Promise<AttestationResult> {
      let ready: Awaited<ReturnType<typeof start>>;
      try {
        ready = await open();
      } catch {
        return { ok: false, reason: "load_failed" };
      }
      try {
        const { sdk, instance } = ready;
        const { token } = await (kind === "write" ? sdk.getLimitedUseToken(instance) : sdk.getToken(instance));
        return token ? { ok: true, token } : { ok: false, reason: "token_failed" };
      } catch {
        return { ok: false, reason: "token_failed" };
      }
    },
  } satisfies AttestationProvider);
}
