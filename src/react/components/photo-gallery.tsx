/**
 * PhotoGallery — section component with collection binding.
 *
 * Renders photo sections in a responsive grid. Supports collection binding
 * (sections from data port) and direct props. Focus moves to first new photo
 * when "Show more" is clicked.
 */
import { createElement, useState, useCallback, useRef } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import { moveFocusTo } from "../../interactions/focus.js";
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
  const gap = (props.gap as "none" | "sm" | "md" | undefined) ?? "md";
  const gapValue = gap === "none" ? "0" : gap === "sm" ? "0.25rem" : "0.5rem";
  const rounded = (props.rounded as boolean | undefined) ?? true;
  const aspect = (props.aspect as "auto" | "square" | "portrait" | "landscape" | undefined) ?? "auto";
  const aspectRatio =
    aspect === "square" ? "1 / 1" : aspect === "portrait" ? "3 / 4" : aspect === "landscape" ? "4 / 3" : undefined;
  // `columns` columns when the width allows (each at least 140px, the 1px keeps rounding from dropping a column),
  // fewer on narrow screens, with no media query: the track minimum is the larger of 140px and an Nth of the row.
  const columnsTemplate = columns
    ? `repeat(auto-fill, minmax(max(140px, calc((100% - ${columns - 1} * ${gapValue}) / ${columns} - 1px)), 1fr))`
    : undefined;
  // The new gap/rounded/aspect props opt into the extra phone layout. A document using only the older props
  // (including `columns`) must render exactly as it did before those props existed.
  const responsiveColumns =
    columns !== undefined && (props.gap !== undefined || props.rounded !== undefined || props.aspect !== undefined)
      ? columns
      : undefined;
  const phoneColumns = responsiveColumns && responsiveColumns >= 4 ? 2 : 1;

  // Track the first image element of newly revealed photos
  const firstNewImageRef = useRef<HTMLImageElement | null>(null);
  const previousVisibleCount = useRef(visibleCount);

  const handleShowMore = useCallback(() => {
    previousVisibleCount.current = visibleCount;
    setVisibleCount((prev) => prev + initialVisibleCount);
    // Focus will be set after render via the ref callback
  }, [visibleCount, initialVisibleCount]);

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.gallery.loading"),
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
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.gallery.empty"));
  }

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": uiText("ui.gallery.label") },
    // An explicit column count holds on wider screens; a phone gets a single readable column.
    responsiveColumns
      ? createElement(
          "style",
          { "data-photo-gallery-style": true },
          `@media(max-width:640px){[data-photo-gallery-columns="${phoneColumns}"]{grid-template-columns:repeat(${phoneColumns},minmax(0,1fr))!important}}`,
        )
      : null,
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
            ...(responsiveColumns ? { "data-photo-gallery-columns": phoneColumns } : {}),
            style: columnsTemplate
              ? { display: "grid", gridTemplateColumns: columnsTemplate, gap: gapValue }
              : gridStyle("200px", gapValue),
          },
          ...visibleImages.map((image, iIndex) =>
            createElement("img", {
              key: iIndex,
              ref: (el: HTMLImageElement | null) => {
                // Track the first newly revealed image for focus
                if (iIndex === previousVisibleCount.current && el && visibleCount > previousVisibleCount.current) {
                  firstNewImageRef.current = el;
                  moveFocusTo(el);
                  previousVisibleCount.current = visibleCount;
                }
              },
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
                height: aspectRatio ? "auto" : "10rem",
                objectFit: "cover" as const,
                borderRadius: rounded ? "0.375rem" : "0",
                cursor: "pointer",
                ...(aspectRatio ? { aspectRatio } : {}),
              },
            }),
          ),
        ),
        hasMore
          ? createElement(
              "button",
              {
                onClick: handleShowMore,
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
              uiText("ui.gallery.showMore"),
            )
          : null,
      );
    }),
  );
}
