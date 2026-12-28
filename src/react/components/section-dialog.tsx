/**
 * SectionDialog — a button that opens nested sections in a modal side panel
 * (e.g. a booking form over the home page). The panel also opens
 * when the URL hash equals `hash`, so a link such as `/#booking` anywhere on
 * the site scrolls to this section and opens it. Escape, the close
 * button and a click on the backdrop close it.
 *
 * Architecture: props-driven; nested sections render through the
 * host's component map (`renderSections`), like ContactTabs.
 */
import { createElement, useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { css, sectionStyle } from "./helpers.js";
import { openModal, closeModal } from "../../interactions/modal.js";

const triggerStyle: CSSProperties = {
  padding: "0.6rem 1.5rem",
  borderRadius: "0.375rem",
  border: "none",
  background: css.accent,
  color: css.accentContrast,
  fontWeight: 600,
  cursor: "pointer",
};

const dialogStyle: CSSProperties = {
  position: "fixed",
  inset: "0 0 0 auto",
  margin: 0,
  width: "min(34rem, 100%)",
  height: "100%",
  maxHeight: "100%",
  overflowY: "auto",
  background: css.surface,
  color: css.text,
  padding: "1.5rem",
  border: "none",
  boxShadow: "-4px 0 16px rgba(0, 0, 0, 0.2)",
  textAlign: "left",
  outline: "none",
};

const closeStyle: CSSProperties = {
  background: "none",
  border: "none",
  fontSize: "1.75rem",
  lineHeight: 1,
  cursor: "pointer",
  color: css.text,
};

const currentHash = (): string => {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
};

export function SectionDialog(props: CmsComponentProps) {
  const { sectionId } = props;
  const triggerLabel = (props.triggerLabel as string | undefined) ?? uiText("ui.dialog.open");
  const title = (props.title as string | undefined) ?? triggerLabel;
  const closeLabel = (props.closeLabel as string | undefined) ?? uiText("ui.dialog.close");
  const prompt = props.prompt as string | undefined;
  const hash = props.hash as string | undefined;
  const sections = props.sections as unknown[] | undefined;
  const renderSections = props.renderSections as ((sections: unknown) => ReactNode) | undefined;
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // `#<hash>` opens the panel on load and whenever the hash changes to it.
  useEffect(() => {
    if (!hash) return;
    const sync = () => {
      if (currentHash() === hash) setOpen(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [hash]);

  const close = useCallback(() => {
    if (dialogRef.current) {
      closeModal(dialogRef.current);
    }
    setOpen(false);
    // Clear the hash so the same link opens the panel again.
    if (hash && currentHash() === hash)
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }, [hash]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return undefined;
    openModal(dialog, {
      returnFocus: triggerRef.current,
      lockScroll: true,
      onClose: () => {
        setOpen(false);
        // Clear the hash on backdrop/Escape close too.
        if (hash && currentHash() === hash) {
          window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
        }
      },
    });
    return () => closeModal(dialog);
  }, [open, hash]);

  const titleId = `${sectionId}-title`;
  return createElement(
    "div",
    {
      id: hash,
      "data-section-id": sectionId,
      style: { ...sectionStyle, textAlign: "center" as const, scrollMarginTop: "4rem" },
    },
    prompt ? createElement("p", { style: { margin: "0 0 1rem", fontSize: "1.125rem" } }, prompt) : null,
    createElement(
      "button",
      { ref: triggerRef, type: "button", "aria-haspopup": "dialog", onClick: () => setOpen(true), style: triggerStyle },
      triggerLabel,
    ),
    // A native modal <dialog> that exists only while open: the closed server HTML (and its sections) is unchanged.
    open
      ? createElement(
          "dialog",
          {
            ref: dialogRef,
            "data-section-dialog": sectionId,
            "aria-labelledby": titleId,
            style: dialogStyle,
          },
          createElement("style", null, "dialog[data-section-dialog]::backdrop{background:rgba(0,0,0,0.5)}"),
          createElement(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "1rem",
                marginBottom: "1rem",
              },
            },
            createElement("h2", { id: titleId, style: { margin: 0, fontSize: "1.25rem" } }, title),
            createElement(
              "button",
              { type: "button", "aria-label": closeLabel, onClick: close, style: closeStyle },
              "×",
            ),
          ),
          renderSections && sections ? renderSections(sections) : null,
        )
      : null,
  );
}
