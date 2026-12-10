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
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { css, sectionStyle } from "./helpers.js";

const triggerStyle: CSSProperties = {
  padding: "0.6rem 1.5rem",
  borderRadius: "0.375rem",
  border: "none",
  background: css.accent,
  color: css.accentContrast,
  fontWeight: 600,
  cursor: "pointer",
};

const backdropStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 50,
  display: "flex",
  justifyContent: "flex-end",
  background: "rgba(0, 0, 0, 0.5)",
};

const panelStyle: CSSProperties = {
  width: "min(34rem, 100%)",
  height: "100%",
  overflowY: "auto",
  background: css.surface,
  color: css.text,
  padding: "1.5rem",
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
  const triggerLabel = (props.triggerLabel as string | undefined) ?? "Open";
  const title = (props.title as string | undefined) ?? triggerLabel;
  const closeLabel = (props.closeLabel as string | undefined) ?? "Close";
  const prompt = props.prompt as string | undefined;
  const hash = props.hash as string | undefined;
  const sections = props.sections as unknown[] | undefined;
  const renderSections = props.renderSections as ((sections: unknown) => ReactNode) | undefined;
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (open) dialogRef.current?.focus();
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    // Clear the hash so the same link opens the panel again.
    if (hash && currentHash() === hash)
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    triggerRef.current?.focus();
  }, [hash]);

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
    open
      ? createElement(
          "div",
          { role: "presentation", "data-dialog-backdrop": sectionId, onClick: close, style: backdropStyle },
          createElement(
            "div",
            {
              ref: dialogRef,
              role: "dialog",
              "aria-modal": true,
              "aria-labelledby": titleId,
              tabIndex: -1,
              onClick: (event: { stopPropagation: () => void }) => event.stopPropagation(),
              onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
                if (event.key === "Escape") close();
              },
              style: panelStyle,
            },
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
          ),
        )
      : null,
  );
}
