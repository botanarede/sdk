/**
 * An API client that makes no call: every method rejects. The server render uses it (forms call the API only from
 * effects, which never run during SSR), and so does the browser runtime of a page whose payload names no API headers.
 */
import type { CmsApiClient } from "../client/cms-api-client.js";

const none = () => Promise.reject(new Error("No API for this page"));

export const INERT_API: CmsApiClient = Object.freeze({
  getItems: none,
  formDefinition: none,
  availability: none,
  submitForm: none,
});
