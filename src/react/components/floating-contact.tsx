/**
 * FloatingContact — layout component for the footer slot: one fixed bottom-right anchor (phone, mail or messaging link).
 *
 * The anchor is named by `aria-label`; its inline icon is hidden from assistive technology. The visible focus ring
 * needs a pseudo-class, which an inline style cannot carry, so the component ships one small rule beside the anchor.
 * It is a round button of fixed size, so it adds no width at narrow screens.
 */
import { createElement, Fragment } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { safeHref } from "../../core/safe-href.js";
import { isLoading, isError, getErrorMessage, css, loadingStyle, errorStyle, externalLinkProps } from "./helpers.js";
import { icon } from "./icons.js";

const FOCUS_RULE = ".cms-floating-contact:focus-visible{outline:3px solid var(--cms-color-text);outline-offset:3px}";

export function FloatingContact(props: CmsComponentProps) {
  const { sectionId } = props;

  if (isLoading(props)) {
    return createElement(
      "div",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.state.loading"),
    );
  }

  if (isError(props)) {
    return createElement(
      "div",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  const href = safeHref(props.href);
  const label = props.label as string | undefined;
  const iconName = (props.icon as "whatsapp" | "phone" | "mail" | undefined) ?? "phone";
  const size = (props.size as "md" | "lg" | undefined) ?? "md";
  const surface = props.surface as string | undefined;
  if (!href || !label) return null;

  return createElement(
    Fragment,
    null,
    createElement("style", null, FOCUS_RULE),
    createElement(
      "a",
      {
        "data-section-id": sectionId,
        className: "cms-floating-contact",
        ...(surface ? { "data-cms-surface": surface } : {}),
        href,
        ...externalLinkProps(href),
        "aria-label": label,
        style: {
          position: "fixed" as const,
          right: "1rem",
          bottom: "1rem",
          zIndex: 50,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: size === "lg" ? "4.5rem" : "3.5rem",
          height: size === "lg" ? "4.5rem" : "3.5rem",
          borderRadius: "50%",
          backgroundColor: surface ? css.bg : css.accent,
          color: surface ? css.text : css.accentContrast,
          boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
          textDecoration: "none",
        },
      },
      icon(iconName, size === "lg" ? 36 : 28),
    ),
  );
}
