/**
 * The one `fetch` of the render engine (allowed by name in `scripts/verify-boundaries.mjs`).
 *
 * Why it is allowed: a bound public table is published as a static file of the release (`/_cms/data/<key>.json`)
 * on the tenant's own host, so the page refreshes its data without the API. The read is same-origin only (a relative
 * path of the fixed shape), sends no credentials, no tenant header and no attestation, refuses redirects, and
 * revalidates with the host cache (`no-cache`). Any failure answers `null`, and the caller keeps the inlined snapshot.
 */
/** A data-file path, optionally under the release base path (`/sub/_cms/data/<key>.json`). */
const DATA_PATH = /^(?:\/[A-Za-z0-9._~-]+)*\/_cms\/data\/[a-f0-9]{16}\.json$/;

export async function readDataFile(path: string): Promise<unknown> {
  if (!DATA_PATH.test(path)) return null;
  try {
    const response = await fetch(path, { cache: "no-cache", credentials: "omit", redirect: "error" });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}
