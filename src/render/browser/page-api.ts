/**
 * The API client of a hydrated page. Only a payload that carries the API's header names (`apiHeaders`, set by the
 * platform through `RenderInput`) gets a real client for the same-origin `/api`; any other page gets the inert client
 * and makes no API call. The names are not a control: the server verifies the tenant, the origin and the attestation.
 */
import { createCmsApiClient, type CmsApiClient } from "../../client/cms-api-client.js";
import { INERT_API } from "../inert-api.js";
import type { SitePayload } from "../site-payload.js";

export function pageApi(
  payload: Pick<SitePayload, "apiHeaders">,
  location: { readonly origin: string; readonly hostname: string },
): CmsApiClient {
  if (!payload.apiHeaders) return INERT_API;
  return createCmsApiClient({
    baseUrl: location.origin,
    headerNames: payload.apiHeaders,
    tenantHost: location.hostname,
    attestation: async () => "local-browser",
  });
}
