/**
 * RadarSection — promoted app-local section component.
 *
 * Renders radar articles in a responsive grid. Uses collection binding (or an
 * `items` prop) and each card is a real link to `<basePath>radar/<slug-or-id>`,
 * so it works without JavaScript and is crawlable; the route-navigate dispatch
 * only enhances the click.
 */
import { createElement, useCallback } from "react";
import type { MouseEvent } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import { prefixBasePath } from "../../behaviors/dispatch.js";
import {
  isLoading,
  isError,
  getErrorMessage,
  dispatchWithWarning,
  css,
  sectionStyle,
  headingStyle,
  loadingStyle,
  errorStyle,
  emptyStyle,
  gridStyle,
  cardStyle,
} from "./helpers.js";

interface RadarArticle {
  id: string;
  title: string;
  excerpt?: string;
  image?: string;
  slug?: string;
  date?: string;
}

export function RadarSection(props: CmsComponentProps) {
  const { sectionId, dispatch } = props;
  const basePath = typeof props.basePath === "string" ? props.basePath : undefined;

  const handleArticleClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, article: RadarArticle, href: string) => {
      // Let modified clicks, middle clicks and new-tab targets behave as plain links.
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      void dispatchWithWarning(sectionId, dispatch, {
        kind: "route-navigate",
        path: `/radar/${article.slug ?? article.id}`,
        ...(basePath !== undefined ? { basePath } : {}),
      }).then((result) => {
        // Dispatch only enhances the link: when it fails, the link itself navigates.
        if (!result.ok && typeof window !== "undefined") window.location.assign(href);
      });
    },
    [basePath, dispatch, sectionId],
  );

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.radar.loading"),
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  const heading = props.heading as string | undefined;
  const emptyMessage = (props.emptyMessage as string) ?? uiText("ui.radar.empty");
  const limit = props.limit as number | undefined;
  // Collection binding: items from __data, or the direct `items` prop.
  const allItems = (props.__data as RadarArticle[] | undefined) ?? (props.items as RadarArticle[] | undefined) ?? [];
  const items = limit ? allItems.slice(0, limit) : allItems;

  if (items.length === 0) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, emptyMessage);
  }

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? uiText("ui.radar.label") },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    createElement(
      "div",
      { style: gridStyle("300px") },
      ...items.map((article) => {
        const path = `/radar/${article.slug ?? article.id}`;
        let href = path;
        try {
          href = prefixBasePath(basePath, path);
        } catch {
          // An invalid basePath leaves the plain path; dispatch reports the refusal on click.
        }
        return createElement(
          "article",
          { key: article.id, style: cardStyle },
          createElement(
            "a",
            {
              href,
              onClick: (event: MouseEvent<HTMLAnchorElement>) => handleArticleClick(event, article, href),
              style: { display: "block", color: "inherit", textDecoration: "none" },
            },
            article.image
              ? createElement("img", {
                  ...imageAttributes(article.image, {
                    width: 640,
                    height: 360,
                    sizes: "(max-width: 768px) 100vw, 33vw",
                    loader: props.imageLoader,
                  }),
                  alt: article.title,
                  style: { width: "100%", height: "10rem", objectFit: "cover" as const },
                })
              : null,
            createElement(
              "div",
              { style: { padding: "1rem" } },
              createElement(
                "h3",
                { style: { fontWeight: 600, fontSize: "1rem", marginBottom: "0.5rem", color: css.text } },
                article.title,
              ),
              article.date
                ? createElement(
                    "p",
                    { style: { fontSize: "0.75rem", color: css.textMuted, marginBottom: "0.5rem" } },
                    article.date,
                  )
                : null,
              article.excerpt
                ? createElement("p", { style: { fontSize: "0.875rem", color: css.textMuted } }, article.excerpt)
                : null,
            ),
          ),
        );
      }),
    ),
  );
}
