/**
 * CtaBanner — section component with a title, short lines, an optional image and one call-to-action anchor.
 *
 * The call to action is a direct link (no behaviour). Colours come from the theme tokens only.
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
  buttonStyle,
  externalLinkProps,
} from "./helpers.js";

export function CtaBanner(props: CmsComponentProps) {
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

  const title = props.title as string | undefined;
  const lines = (props.lines as string[] | undefined) ?? [];
  const image = props.image as { src: string; alt: string } | undefined;
  const ctaLabel = props.ctaLabel as string | undefined;
  const ctaHref = props.ctaHref as string | undefined;
  const layout = (props.layout as "split" | "strip" | undefined) ?? "split";

  if (layout === "strip") {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: sectionStyle },
      createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: image ? "repeat(auto-fit, minmax(min(100%, 240px), 1fr))" : "1fr",
            gap: "1.5rem",
            alignItems: "stretch",
            maxWidth: "1200px",
            margin: "0 auto",
          },
        },
        createElement(
          "div",
          {
            style: {
              padding: "1.5rem",
              borderRadius: "0.5rem",
              backgroundColor: css.surface,
              border: `1px solid ${css.border}`,
              alignSelf: "stretch",
            },
          },
          title ? createElement("h2", { style: headingStyle }, title) : null,
          ...lines.map((line, index) =>
            createElement("p", { key: index, style: { marginBottom: "0.5rem", color: css.textMuted } }, line),
          ),
        ),
        image
          ? createElement("img", {
              ...imageAttributes(image.src, {
                width: 800,
                height: 600,
                sizes: "(max-width: 768px) 100vw, 33vw",
                loader: props.imageLoader,
              }),
              alt: image.alt,
              style: {
                width: "100%",
                height: "100%",
                minHeight: "8rem",
                objectFit: "cover" as const,
                borderRadius: "0.5rem",
              },
            })
          : null,
        ctaLabel && ctaHref
          ? createElement(
              "a",
              {
                href: safeHref(ctaHref),
                ...externalLinkProps(ctaHref),
                style: {
                  ...buttonStyle,
                  textDecoration: "none",
                  alignSelf: "center",
                  justifySelf: "end",
                  whiteSpace: "nowrap" as const,
                  padding: "0.75rem 1.5rem",
                  fontSize: "1rem",
                },
              },
              ctaLabel,
            )
          : null,
      ),
    );
  }

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle },
    createElement(
      "div",
      {
        style: {
          display: "grid",
          gridTemplateColumns: image ? "repeat(auto-fit, minmax(min(100%, 280px), 1fr))" : "1fr",
          gap: "2rem",
          alignItems: "center",
          maxWidth: "1200px",
          margin: "0 auto",
          textAlign: image ? ("left" as const) : ("center" as const),
        },
      },
      createElement(
        "div",
        null,
        title ? createElement("h2", { style: headingStyle }, title) : null,
        ...lines.map((line, index) =>
          createElement("p", { key: index, style: { marginBottom: "0.5rem", color: css.textMuted } }, line),
        ),
        ctaLabel && ctaHref
          ? createElement(
              "a",
              {
                href: safeHref(ctaHref),
                ...externalLinkProps(ctaHref),
                style: {
                  ...buttonStyle,
                  textDecoration: "none",
                  marginTop: "1rem",
                  padding: "0.75rem 1.5rem",
                  fontSize: "1rem",
                },
              },
              ctaLabel,
            )
          : null,
      ),
      image
        ? createElement("img", {
            ...imageAttributes(image.src, {
              width: 800,
              height: 600,
              sizes: "(max-width: 768px) 100vw, 50vw",
              loader: props.imageLoader,
            }),
            alt: image.alt,
            style: { width: "100%", height: "auto", borderRadius: "0.5rem", objectFit: "cover" as const },
          })
        : null,
    ),
  );
}
