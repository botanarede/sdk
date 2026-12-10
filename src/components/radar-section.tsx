/**
 * RadarSection — promoted app-local section component.
 *
 * Renders radar articles in a responsive grid. Uses collection binding
 * and dispatches route-navigate behavior on article click.
 */
import { createElement, useCallback } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { imageAttributes } from "../core/image.js";
import {
  isLoading,
  isError,
  getErrorMessage,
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

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      "Loading articles…",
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
  const emptyMessage = (props.emptyMessage as string) ?? "No articles available.";
  const limit = props.limit as number | undefined;
  // Collection binding: items from __data or direct prop
  const allItems = (props.__data as RadarArticle[] | undefined) ?? [];
  const items = limit ? allItems.slice(0, limit) : allItems;

  if (items.length === 0) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: emptyStyle },
      emptyMessage,
    );
  }

  const handleArticleClick = useCallback(
    (article: RadarArticle) => {
      const path = article.slug ? `/radar/${article.slug}` : `/radar/${article.id}`;
      void dispatch({
        kind: "route-navigate",
        path,
      });
    },
    [dispatch],
  );

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? "Radar" },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    createElement(
      "div",
      { style: gridStyle("300px") },
      ...items.map((article) =>
        createElement(
          "article",
          {
            key: article.id,
            style: { ...cardStyle, cursor: "pointer" },
            role: "link",
            tabIndex: 0,
            onClick: () => handleArticleClick(article),
            onKeyDown: (e: { key: string; preventDefault: () => void }) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleArticleClick(article);
              }
            },
            "aria-label": article.title,
          },
          article.image
            ? createElement("img", {
                ...imageAttributes(article.image, { width: 640, height: 360, sizes: "(max-width: 768px) 100vw, 33vw", loader: props.imageLoader }),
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
              ? createElement(
                  "p",
                  { style: { fontSize: "0.875rem", color: css.textMuted } },
                  article.excerpt,
                )
              : null,
          ),
        ),
      ),
    ),
  );
}
