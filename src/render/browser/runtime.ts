/**
 * Browser runtime of a rendered release: one content-hashed bundle per engine version
 * (`/_cms/static/runtime.<hash>.js`), shared by every page and tenant. It hydrates `document` with the same tree the
 * engine rendered (`SiteDocument`), then refreshes the bound sections from the release's own data files.
 *
 * Forms keep the SDK browser client (same-origin `/api`). The data refresh sends no
 * tenant header, no attestation and no API call (`data-file.ts`).
 */
import { createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { createCmsApiClient } from "../../client/cms-api-client.js";
import { SiteDocument, type SectionData, type SitePayload } from "../site-app.js";
import { readDataFile } from "./data-file.js";
import { refreshBindings } from "./data-refresh.js";

const node = document.getElementById("__cms_data");
if (node?.textContent) {
  const payload = JSON.parse(node.textContent) as SitePayload;
  const api = createCmsApiClient({
    baseUrl: location.origin,
    tenantHost: location.hostname,
    attestation: async () => "local-browser",
  });
  const onReady = (update: (data: SectionData) => void) => {
    void refreshBindings(payload, update, { read: readDataFile, now: () => new Date() });
  };
  hydrateRoot(document, createElement(SiteDocument, { lang: document.documentElement.lang, payload, api, onReady }));
}
