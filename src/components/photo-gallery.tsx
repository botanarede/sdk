/**
 * PhotoGallery — section component with collection binding.
 *
 * Renders photo sections in a responsive grid. Supports collection binding
 * (sections from data port) and direct props.
 */
import { createElement, useState } from "react";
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
} from "./helpers.js";

interface GalleryImageItem {
  src: string;
  alt: string;
  thumb?: string;
}

interface GallerySection {
  title?: string;
  images: GalleryImageItem[];
}

export function PhotoGallery(props: CmsComponentProps) {
  const { sectionId } = props;
  // Clamp initialVisibleCount to minimum of 1
  const initialVisibleCount = Math.max(1, (props.initialVisibleCount as number | undefined) ?? 12);
  const [visibleCount, setVisibleCount] = useState(initialVisibleCount);
  const columns =
    props.columns === undefined ? undefined : Math.min(6, Math.max(1, Math.round(props.columns as number)));
  // `columns` columns when the width allows (each at least 140px, the 1px keeps rounding from dropping a column),
  // fewer on narrow screens, with no media query: the track minimum is the larger of 140px and an Nth of the row.
  const columnsTemplate = columns
    ? `repeat(auto-fill, minmax(max(140px, calc((100% - ${columns - 1} * 0.5rem) / ${columns} - 1px)), 1fr))`
    : undefined;

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      "Loading photos…",
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  // Collection binding: sections from __data or direct prop
  const sections =
    (props.sections as GallerySection[] | undefined) ?? (props.__data as GallerySection[] | undefined) ?? [];

  if (sections.length === 0) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, "No photos available.");
  }

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": "Photo Gallery" },
    ...sections.map((gallerySection, sIndex) => {
      const visibleImages = gallerySection.images.slice(0, visibleCount);
      const hasMore = gallerySection.images.length > visibleCount;

      return createElement(
        "div",
        { key: sIndex, style: { marginBottom: "2rem" } },
        gallerySection.title
          ? createElement("h3", { style: { ...headingStyle, fontSize: "1.25rem" } }, gallerySection.title)
          : null,
        createElement(
          "div",
          {
            style: columnsTemplate
              ? { display: "grid", gridTemplateColumns: columnsTemplate, gap: "0.5rem" }
              : gridStyle("200px", "0.5rem"),
          },
          ...visibleImages.map((image, iIndex) =>
            createElement("img", {
              key: iIndex,
              ...imageAttributes(image.thumb ?? image.src, {
                width: 384,
                height: 256,
                sizes: columns
                  ? `(max-width: 768px) 50vw, ${Math.ceil(100 / columns)}vw`
                  : "(max-width: 768px) 50vw, 200px",
                loader: props.imageLoader,
              }),
              alt: image.alt,
              style: {
                width: "100%",
                height: "10rem",
                objectFit: "cover" as const,
                borderRadius: "0.375rem",
                cursor: "pointer",
              },
            }),
          ),
        ),
        hasMore
          ? createElement(
              "button",
              {
                onClick: () => setVisibleCount((prev) => prev + initialVisibleCount),
                style: {
                  display: "block",
                  margin: "1rem auto 0",
                  padding: "0.5rem 1rem",
                  border: `1px solid ${css.border}`,
                  borderRadius: "0.375rem",
                  background: "none",
                  color: css.accent,
                  cursor: "pointer",
                  fontSize: "0.875rem",
                },
              },
              "Show more",
            )
          : null,
      );
    }),
  );
}
