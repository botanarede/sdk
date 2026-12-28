/**
 * MenuDisplay — content component with page navigation.
 *
 * Renders menu pages (front/back images) with page navigation.
 * Keyboard accessible: arrow keys navigate pages.
 */
import { createElement, useState, useCallback, useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import { openModal, closeModal } from "../../interactions/modal.js";
import {
  isLoading,
  isError,
  getErrorMessage,
  css,
  sectionStyle,
  loadingStyle,
  errorStyle,
  emptyStyle,
  buttonStyle,
} from "./helpers.js";

interface MenuPage {
  front: string;
  back?: string;
  label?: string;
}

export function MenuDisplay(props: CmsComponentProps) {
  const { sectionId } = props;
  const [currentPage, setCurrentPage] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement>(null);

  const pages = (props.pages as MenuPage[] | undefined) ?? [];
  const fullscreenLabel = (props.fullscreenLabel as string | undefined) ?? uiText("ui.menu.fullscreen");

  const closeFullscreen = useCallback(() => {
    if (dialogRef.current) {
      closeModal(dialogRef.current);
    }
    setFullscreen(false);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!fullscreen || !dialog) return undefined;
    openModal(dialog, {
      returnFocus: fullscreenButtonRef.current,
      lockScroll: true,
      onClose: () => setFullscreen(false),
    });
    return () => closeModal(dialog);
  }, [fullscreen]);

  // Clamp currentPage when pages array shrinks
  useEffect(() => {
    if (pages.length > 0 && currentPage >= pages.length) {
      setCurrentPage(pages.length - 1);
      setShowBack(false);
    }
  }, [pages.length, currentPage]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentPage((prev) => Math.max(0, prev - 1));
        setShowBack(false);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentPage((prev) => Math.min(pages.length - 1, prev + 1));
        setShowBack(false);
      }
    },
    [pages.length],
  );

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.menu.loading"),
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  if (pages.length === 0) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.menu.empty"));
  }

  const page = pages[currentPage];
  const imageSrc = showBack && page.back ? page.back : page.front;

  const navButtonStyle = {
    ...buttonStyle,
    padding: "0.375rem 0.75rem",
    fontSize: "0.875rem",
  };

  const disabledNavStyle = {
    ...navButtonStyle,
    opacity: 0.5,
    cursor: "not-allowed",
  };

  return createElement(
    "section",
    {
      "data-section-id": sectionId,
      style: { ...sectionStyle, textAlign: "center" as const },
      "aria-label": uiText("ui.menu.label"),
      tabIndex: 0,
      onKeyDown: handleKeyDown,
    },
    // Page image
    createElement("img", {
      ...imageAttributes(imageSrc, {
        width: 1080,
        height: 1528,
        sizes: "(max-width: 768px) 100vw, 50vw",
        priority: true,
        loader: props.imageLoader,
      }),
      alt:
        page.label ??
        uiText("ui.menu.page", undefined, { page: currentPage + 1 }) +
          (showBack ? uiText("ui.menu.pageBackSuffix") : ""),
      style: {
        width: "auto",
        height: "auto",
        maxWidth: "100%",
        maxHeight: "70vh",
        objectFit: "contain" as const,
        borderRadius: "0.5rem",
        border: `1px solid ${css.border}`,
      },
    }),
    // Navigation
    createElement(
      "nav",
      {
        "aria-label": uiText("ui.menu.pages"),
        style: {
          marginTop: "1rem",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: "0.5rem",
          flexWrap: "wrap" as const,
        },
      },
      createElement(
        "button",
        {
          onClick: () => {
            setCurrentPage((p) => Math.max(0, p - 1));
            setShowBack(false);
          },
          disabled: currentPage === 0,
          style: currentPage === 0 ? disabledNavStyle : navButtonStyle,
          "aria-label": uiText("ui.menu.previousPage"),
        },
        uiText("ui.menu.previousButton"),
      ),
      createElement(
        "span",
        { style: { fontSize: "0.875rem", color: css.textMuted } },
        `${currentPage + 1} / ${pages.length}`,
      ),
      createElement(
        "button",
        {
          onClick: () => {
            setCurrentPage((p) => Math.min(pages.length - 1, p + 1));
            setShowBack(false);
          },
          disabled: currentPage === pages.length - 1,
          style: currentPage === pages.length - 1 ? disabledNavStyle : navButtonStyle,
          "aria-label": uiText("ui.menu.nextPage"),
        },
        uiText("ui.menu.nextButton"),
      ),
      page.back
        ? createElement(
            "button",
            {
              onClick: () => setShowBack((prev) => !prev),
              style: {
                ...navButtonStyle,
                backgroundColor: css.surface,
                color: css.text,
                border: `1px solid ${css.border}`,
              },
            },
            showBack
              ? ((props.frontLabel as string | undefined) ?? uiText("ui.menu.showFront"))
              : ((props.backLabel as string | undefined) ?? uiText("ui.menu.showBack")),
          )
        : null,
      createElement(
        "button",
        {
          ref: fullscreenButtonRef,
          type: "button",
          onClick: () => setFullscreen(true),
          style: navButtonStyle,
          "aria-haspopup": "dialog",
        },
        fullscreenLabel,
      ),
    ),
    // The viewer is a native modal <dialog> that exists only while open: the closed server HTML is unchanged, and no
    // display rule can override the UA hiding of a closed dialog. Layout lives on the inner wrapper.
    fullscreen
      ? createElement(
          "dialog",
          {
            ref: dialogRef,
            "aria-label": uiText("ui.menu.fullscreenDialog"),
            style: {
              position: "fixed",
              inset: 0,
              margin: 0,
              width: "100vw",
              height: "100vh",
              maxWidth: "100vw",
              maxHeight: "100vh",
              padding: 0,
              border: "none",
              background: "rgba(0,0,0,0.9)",
            },
          },
          createElement(
            "div",
            { style: { display: "grid", placeItems: "center", width: "100%", height: "100%" } },
            createElement("img", {
              src: imageSrc,
              alt: page.label ?? uiText("ui.menu.page", undefined, { page: currentPage + 1 }),
              style: { maxWidth: "100vw", maxHeight: "100vh", objectFit: "contain" as const },
            }),
            createElement(
              "button",
              {
                type: "button",
                "aria-label": uiText("ui.dialog.close"),
                onClick: closeFullscreen,
                style: {
                  position: "absolute" as const,
                  top: "1rem",
                  right: "1rem",
                  background: "none",
                  border: "none",
                  color: "#fff",
                  fontSize: "2rem",
                  cursor: "pointer",
                },
              },
              "×",
            ),
          ),
        )
      : null,
  );
}
