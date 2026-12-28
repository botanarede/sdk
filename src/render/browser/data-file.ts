/**
 * The one `fetch` of the render engine (allowed by name in `scripts/verify-boundaries.mjs`).
 *
 * Why it is allowed: a bound public table is published as a static file of the release (`/_cms/data/<key>.json`), and
 * the site texts as another (`/_cms/text/<locale>.json`), on the tenant's own host, so the page refreshes both without
 * the API. The read is same-origin only (a relative path of one of the two fixed shapes), sends no credentials, no tenant header and no attestation, refuses redirects, and
 * revalidates with the host cache (`no-cache`). Any failure answers `null`, and the caller keeps the inlined snapshot.
 */
import { TEXT_LOCALE_PATTERN } from "../../contracts/render/published-text.js";

/** A data-file or text-file path, optionally under the release base path (`/sub/_cms/data/<key>.json`). */
const FILE_PATH = new RegExp(
  `^(?:/[A-Za-z0-9._~-]+)*/_cms/(?:data/[a-f0-9]{16}|text/${TEXT_LOCALE_PATTERN.source.slice(1, -1)})\\.json$`,
);

export async function readDataFile(path: string): Promise<unknown> {
  if (!FILE_PATH.test(path)) return null;
  try {
    const response = await fetch(path, { cache: "no-cache", credentials: "omit", redirect: "error" });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}
