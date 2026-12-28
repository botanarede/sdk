/**
 * Browser runtime of a rendered release: one content-hashed bundle per engine version
 * (`/_cms/static/runtime.<hash>.js`), shared by every page and tenant. It hydrates `document` with the same tree the
 * engine rendered (`SiteDocument`), then refreshes the bound sections and the texts from the release's own files.
 *
 * Forms use the SDK browser client (same-origin `/api`) only when the payload names the API's headers
 * (`page-api.ts`); otherwise they make no API call. The data and text refreshes send no tenant header, no attestation and no API
 * call (`data-file.ts`).
 */
import { createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import Markdown from "react-markdown";
import { SiteDocument } from "../site-app.js";
import type { SectionData, SitePayload } from "../../../render/site-payload.js";
import { readDataFile } from "../../../render/browser/data-file.js";
import { refreshBindings } from "../../../render/browser/data-refresh.js";
import { refreshText } from "../../../render/browser/text-refresh.js";
import { pageApi } from "../../../render/browser/page-api.js";
import { setUiTextOverrides } from "../../../text/ambient.js";

const node = document.getElementById("__cms_data");
if (node?.textContent) {
  const payload = JSON.parse(node.textContent) as SitePayload;
  const api = pageApi(payload, location);
  const onReady = (update: (data: SectionData) => void, updateTexts: (next: SitePayload) => void) => {
    void refreshBindings(payload, update, { read: readDataFile, now: () => new Date() });
    const applyTexts = (next: SitePayload) => {
      setUiTextOverrides(next.chrome.uiText);
      updateTexts(next);
    };
    void refreshText(payload, applyTexts, { read: readDataFile });
  };
  // The bundle inlines react-markdown, so the browser renders Markdown exactly as the server did.
  const renderMarkdown = (markdown: string) => createElement(Markdown, { children: markdown });
  const tree = createElement(SiteDocument, {
    lang: document.documentElement.lang,
    payload,
    api,
    onReady,
    renderMarkdown,
  });
  setUiTextOverrides(payload.chrome.uiText);
  hydrateRoot(document, tree, {
    onRecoverableError: (error) => console.error("CMS_HYDRATION_MISMATCH", error),
    onUncaughtError: (error) => console.error("CMS_UNCAUGHT", error),
  });
}
