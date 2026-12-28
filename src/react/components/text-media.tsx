/**
 * TextMedia — section component with a heading, paragraphs and an optional image beside them.
 *
 * Optional tags render as a plain list (labels, not controls) and optional links as anchors. Colours come from the
 * theme tokens only; a coloured band is a section surface, not a prop.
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
  linkStyle,
  externalLinkProps,
} from "./helpers.js";

interface TextMediaLink {
  label: string;
  href: string;
}

export function TextMedia(props: CmsComponentProps) {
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
  const paragraphs = (props.paragraphs as string[] | undefined) ?? [];
  const image = props.image as { src: string; alt: string } | undefined;
  const imagePosition = (props.imagePosition as "left" | "right" | undefined) ?? "right";
  const mediaSide = props.mediaSide as "start" | "end" | undefined;
  const effectiveImagePosition = mediaSide ? (mediaSide === "start" ? "left" : "right") : imagePosition;
  const columns = props.columns as "1:1" | "3:2" | "2:1" | undefined;
  const align = (props.align as "start" | "center" | undefined) ?? "center";
  // The ratio names text:media; an image on the left swaps the two tracks.
  const textShare = columns === "3:2" ? 3 : columns === "2:1" ? 2 : 1;
  const mediaShare = columns === "3:2" ? 2 : columns === "2:1" ? 1 : 1;
  const ratioTemplate = columns
    ? effectiveImagePosition === "left"
      ? `minmax(0, ${mediaShare}fr) minmax(0, ${textShare}fr)`
      : `minmax(0, ${textShare}fr) minmax(0, ${mediaShare}fr)`
    : undefined;
  const tags = (props.tags as string[] | undefined) ?? [];
  const links = (props.links as TextMediaLink[] | undefined) ?? [];

  const text = createElement(
    "div",
    { key: "text" },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    ...paragraphs.map((paragraph, index) =>
      createElement("p", { key: index, style: { marginBottom: "1rem", lineHeight: 1.7 } }, paragraph),
    ),
    tags.length > 0
      ? createElement(
          "ul",
          {
            style: {
              display: "flex",
              flexWrap: "wrap" as const,
              gap: "0.5rem",
              listStyle: "none",
              padding: 0,
              margin: "0 0 1rem",
            },
          },
          ...tags.map((tag, index) =>
            createElement(
              "li",
              {
                key: index,
                style: {
                  border: `1px solid ${css.border}`,
                  borderRadius: "999px",
                  padding: "0.25rem 0.75rem",
                  fontSize: "0.875rem",
                  color: css.textMuted,
                },
              },
              tag,
            ),
          ),
        )
      : null,
    links.length > 0
      ? createElement(
          "p",
          { style: { display: "flex", flexWrap: "wrap" as const, gap: "1rem" } },
          ...links.map((link, index) =>
            createElement(
              "a",
              {
                key: index,
                href: safeHref(link.href),
                ...externalLinkProps(link.href),
                style: { ...linkStyle, fontWeight: 600 },
              },
              link.label,
            ),
          ),
        )
      : null,
  );

  const media = image
    ? createElement("img", {
        key: "media",
        ...imageAttributes(image.src, {
          width: 960,
          height: 720,
          sizes: "(max-width: 768px) 100vw, 50vw",
          loader: props.imageLoader,
        }),
        alt: image.alt,
        style: { width: "100%", height: "auto", borderRadius: "0.5rem", objectFit: "cover" as const },
      })
    : null;

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle },
    // Explicit ratios hold on wider screens; narrow screens always stack so the media and text stay readable.
    columns
      ? createElement(
          "style",
          { "data-text-media-columns": true },
          "@media(max-width:768px){[data-text-media-columns]{grid-template-columns:minmax(0,1fr)!important}}",
        )
      : null,
    createElement(
      "div",
      {
        "data-image-position": media ? effectiveImagePosition : undefined,
        ...(mediaSide ? { "data-media-side": mediaSide } : {}),
        ...(columns ? { "data-text-media-columns": true } : {}),
        style: {
          display: "grid",
          gridTemplateColumns: media ? (ratioTemplate ?? "repeat(auto-fit, minmax(min(100%, 320px), 1fr))") : "1fr",
          gap: "2rem",
          alignItems: align,
          maxWidth: "1200px",
          margin: "0 auto",
        },
      },
      ...(effectiveImagePosition === "left" ? [media, text] : [text, media]),
    ),
  );
}
