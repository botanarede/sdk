/**
 * Data refresh after hydration. Pure apart from the injected reader and clock, so it is tested
 * without a browser.
 *
 * For each bound data file of the page: parse it with `PublishedDataSchema`; keep the inlined snapshot unless the file
 * is for the same binding and either carries a newer `dataRevision`, or carries the same one while the visitor's day
 * (in the site's time zone) is not the day the snapshot was taken, so a `"@today"` filter never shows yesterday's
 * rows. An older revision is never applied. Any read or parse failure keeps the snapshot.
 */
import { PublishedDataSchema } from "../../contracts/render/published-data.js";
import { applyDeferred, todayIn } from "../binding.js";
import type { SectionData, SitePayload } from "../site-payload.js";
import { prefixUrl } from "../base-path.js";

export interface RefreshDeps {
  readonly read: (path: string) => Promise<unknown>;
  readonly now: () => Date;
}

export async function refreshBindings(
  payload: SitePayload,
  update: (data: SectionData) => void,
  deps: RefreshDeps,
): Promise<number> {
  let applied = 0;
  const today = todayIn(deps.now(), payload.timeZone);
  for (const binding of payload.bindings) {
    let raw: unknown;
    try {
      raw = await deps.read(prefixUrl(payload.basePath ?? "/", binding.path));
    } catch {
      continue;
    }
    const parsed = PublishedDataSchema.safeParse(raw);
    if (!parsed.success || parsed.data.bindingKey !== binding.bindingKey || parsed.data.kind !== binding.kind) continue;
    const file = parsed.data;
    const newer = file.dataRevision > payload.dataRevision;
    const dayChanged =
      file.dataRevision === payload.dataRevision && file.deferred?.where !== undefined && today !== payload.snapshotDay;
    if (!newer && !dayChanged) continue;
    const value = file.kind === "document" ? (file.items[0] ?? null) : applyDeferred(file.items, file.deferred, today);
    update(Object.fromEntries(binding.sections.map((sectionId) => [sectionId, value])));
    applied += 1;
  }
  return applied;
}
