/**
 * LunchSection — section component with media.
 *
 * Renders a section with heading, preview image, optional video, and gallery.
 */
import { createElement } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import { safeHref } from "../../core/safe-href.js";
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
} from "./helpers.js";

interface GalleryImage {
  src: string;
  alt: string;
}

export function LunchSection(props: CmsComponentProps) {
  const { sectionId } = props;

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.state.loading"),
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
  const previewImage = props.previewImage as string | undefined;
  const videoUrl = props.videoUrl as string | undefined;
  const galleryImages = (props.galleryImages as GalleryImage[] | undefined) ?? [];
  const info = props.info as string | undefined;
  const links = (props.links as { label: string; href: string }[] | undefined) ?? [];

  if (!previewImage && !videoUrl && galleryImages.length === 0) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.lunch.empty"));
  }

  const mediaContainerStyle = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
    gap: "1rem",
    marginTop: "1rem",
  };

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? uiText("ui.lunch.label") },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    // Main media
    previewImage && !videoUrl
      ? createElement("img", {
          ...imageAttributes(previewImage, {
            width: 1200,
            height: 675,
            sizes: "(max-width: 1200px) 100vw, 1200px",
            loader: props.imageLoader,
          }),
          alt: heading ?? uiText("ui.lunch.preview"),
          style: {
            width: "100%",
            height: "auto",
            maxHeight: "24rem",
            objectFit: "cover" as const,
            borderRadius: "0.5rem",
          },
        })
      : null,
    videoUrl
      ? /\.(mp4|webm|ogg)(\?|$)/i.test(videoUrl) || props.videoKind === "file"
        ? createElement("video", {
            src: videoUrl,
            controls: true,
            playsInline: true,
            preload: "metadata",
            poster: previewImage,
            "aria-label": heading ?? uiText("ui.lunch.video"),
            style: { width: "100%", maxHeight: "32rem", borderRadius: "0.5rem", background: "#000" },
          })
        : createElement(
            "div",
            {
              style: {
                position: "relative" as const,
                paddingBottom: "56.25%",
                height: 0,
                overflow: "hidden",
                borderRadius: "0.5rem",
              },
            },
            createElement("iframe", {
              src: videoUrl,
              style: { position: "absolute" as const, top: 0, left: 0, width: "100%", height: "100%" },
              allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
              allowFullScreen: true,
              title: heading ?? uiText("ui.lunch.video"),
            }),
          )
      : null,
    // Gallery
    galleryImages.length > 0
      ? createElement(
          "div",
          { style: mediaContainerStyle },
          ...galleryImages.map((img, index) =>
            createElement("img", {
              key: index,
              ...imageAttributes(img.src, {
                width: 640,
                height: 384,
                sizes: "(max-width: 768px) 100vw, 33vw",
                loader: props.imageLoader,
              }),
              alt: img.alt,
              style: {
                width: "100%",
                height: "12rem",
                objectFit: "cover" as const,
                borderRadius: "0.375rem",
              },
            }),
          ),
        )
      : null,
    // Offer details and calls to action
    info ? createElement("p", { style: { marginTop: "1rem", whiteSpace: "pre-line" as const } }, info) : null,
    links.length > 0
      ? createElement(
          "div",
          { style: { display: "flex", gap: "0.75rem", flexWrap: "wrap" as const, marginTop: "1rem" } },
          ...links.map((link) =>
            createElement(
              "a",
              {
                key: link.href,
                href: safeHref(link.href),
                style: {
                  padding: "0.5rem 1rem",
                  borderRadius: "4px",
                  background: css.accent,
                  color: css.accentContrast,
                  textDecoration: "none",
                },
              },
              link.label,
            ),
          ),
        )
      : null,
  );
}
