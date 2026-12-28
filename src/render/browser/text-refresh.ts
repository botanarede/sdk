/**
 * Text refresh after hydration. Pure apart from the injected reader, so it is tested without a browser.
 *
 * The text file of the page's locale replaces the page's texts only when it parses, is for that locale and carries a
 * newer `textRevision` than the page. Any read or parse failure keeps the texts of the render. The keys are those of
 * `/text`: the payload is read back as a one-page site document and written with `applyText`.
 */
import { PublishedTextSchema, publishedTextPath } from "../../contracts/render/published-text.js";
import type { SiteDocument } from "../../schema/site-document.js";
import { applyText, type TextCatalogue } from "../../text/document.js";
import { prefixPayloadUrls, prefixUrl, unprefixPayloadUrls } from "../base-path.js";
import type { SitePayload } from "../site-payload.js";

export interface TextRefreshDeps {
  readonly read: (path: string) => Promise<unknown>;
}

/** The payload with the catalogue's texts in its chrome, not-found texts and section props. */
function withTexts(payload: SitePayload, catalogue: TextCatalogue): SitePayload | null {
  const basePath = payload.basePath ?? "/";
  const { chrome, notFound, plan } = unprefixPayloadUrls(basePath, {
    chrome: payload.chrome,
    notFound: payload.notFound,
    plan: payload.plan,
  });
  const page = plan && {
    id: plan.pageId,
    sections: plan.slots.flatMap((slot) =>
      slot.instances.map((instance) => ({
        id: instance.sectionId,
        type: instance.componentType,
        props: instance.props,
      })),
    ),
  };
  const applied = applyText(
    { site: { ...chrome, notFound }, tenant: { pages: page ? [page] : [] } } as unknown as SiteDocument,
    catalogue,
  );
  if (!applied.ok) return null;
  const { notFound: nextNotFound, ...nextChrome } = applied.document.site;
  // `applyText` keeps the order of the sections, so they are read back by position.
  const sections = applied.document.tenant.pages[0]?.sections ?? [];
  let position = 0;
  return {
    ...payload,
    ...prefixPayloadUrls(basePath, {
      chrome: nextChrome as unknown as SitePayload["chrome"],
      ...(nextNotFound ? { notFound: nextNotFound } : {}),
      ...(plan
        ? {
            plan: {
              ...plan,
              slots: plan.slots.map((slot) => ({
                ...slot,
                instances: slot.instances.map((instance) => ({
                  ...instance,
                  props: sections[position++]!.props as Record<string, unknown>,
                })),
              })),
            },
          }
        : {}),
    }),
  };
}

/** Never rejects: resolves to `false` when the file is not applied, whatever the cause. */
export async function refreshText(
  payload: SitePayload,
  update: (next: SitePayload) => void,
  deps: TextRefreshDeps,
): Promise<boolean> {
  try {
    const raw = await deps.read(prefixUrl(payload.basePath ?? "/", publishedTextPath(payload.locale)));
    const parsed = PublishedTextSchema.safeParse(raw);
    if (!parsed.success || parsed.data.locale !== payload.locale) return false;
    if (parsed.data.textRevision <= (payload.textRevision ?? 0)) return false;
    const next = withTexts(payload, parsed.data.text);
    if (!next) return false;
    update(next);
    return true;
  } catch {
    return false;
  }
}
