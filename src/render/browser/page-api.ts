/**
 * The API client of a hydrated page. Only a payload that carries the API's header names (`apiHeaders`, set by the
 * platform through `RenderInput`) gets a real client for the same-origin `/api`; any other page gets the inert client
 * and makes no API call. The names are not a control: the server verifies the tenant, the origin and the attestation.
 *
 * The attestation provider follows `payload.attestation`: the development adapter without it, and the inert client
 * when the configuration is refused. The App Check adapter loads on the first token request only.
 */
import {
  ATTESTATION_CONTRACT_VERSION,
  AttestationConfigSchema,
  devAttestation,
  type AttestationConfig,
  type AttestationProvider,
} from "../../attestation/index.js";
import type { createAppCheckAttestation } from "../../attestation/app-check/index.js";
import { createCmsApiClient, type CmsApiClient } from "../../client/cms-api-client.js";
import { INERT_API } from "../inert-api.js";
import type { SitePayload } from "../site-payload.js";

type AppCheckLoader = () => Promise<{ readonly createAppCheckAttestation: typeof createAppCheckAttestation }>;

// The runtime build turns this import into its own content-hashed chunk, so pages without a form never load it.
const loadAppCheck: AppCheckLoader = () => import("../../attestation/app-check/index.js");

function appCheck(config: AttestationConfig, hostname: string, load: AppCheckLoader): AttestationProvider {
  let adapter: Promise<AttestationProvider> | undefined;
  return {
    id: config.provider,
    contractVersion: ATTESTATION_CONTRACT_VERSION,
    async token(request) {
      adapter ??= load().then((module) => module.createAppCheckAttestation(config, { hostname }));
      try {
        return await (await adapter).token(request);
      } catch {
        adapter = undefined;
        return { ok: false, reason: "load_failed" };
      }
    },
  };
}

function providerOf(config: unknown, hostname: string, load: AppCheckLoader): AttestationProvider | null {
  if (config === undefined) return devAttestation;
  const parsed = AttestationConfigSchema.safeParse(config);
  return parsed.success ? appCheck(parsed.data, hostname, load) : null;
}

export function pageApi(
  payload: Pick<SitePayload, "apiHeaders" | "attestation">,
  location: { readonly origin: string; readonly hostname: string },
  load: AppCheckLoader = loadAppCheck,
): CmsApiClient {
  if (!payload.apiHeaders) return INERT_API;
  const provider = providerOf(payload.attestation, location.hostname, load);
  if (!provider) return INERT_API;
  return createCmsApiClient({
    baseUrl: location.origin,
    headerNames: payload.apiHeaders,
    tenantHost: location.hostname,
    attestation: async (request) => {
      const result = await provider.token(request);
      // No call without a token: the form shows its failure message and the next attempt asks again.
      if (result.ok) return result.token;
      throw new Error(request.kind === "write" ? "The form could not be sent" : "The form could not be loaded");
    },
  });
}
