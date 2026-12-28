/**
 * AlbumGrid — album cards (cover, name, date) in their configured order,
 * each linking to its external album in a new tab, with a cover preview
 * modal that closes by its button, a backdrop click or Escape (albums
 * are edited as ordinary items with an `order` field).
 */
import { createElement, useCallback, useEffect, useRef, useState } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import { safeHref } from "../../core/safe-href.js";
import { openModal, closeModal } from "../../interactions/modal.js";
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

interface AlbumItem {
  id: string;
  name: string;
  date?: string;
  cover?: string;
  link?: string;
  order?: number;
}

/** Albums by ascending `order`; albums without one keep their relative position, last. */
export function sortAlbums(items: readonly AlbumItem[]): AlbumItem[] {
  const rank = (item: AlbumItem) => (typeof item.order === "number" ? item.order : Number.POSITIVE_INFINITY);
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index)
    .map(({ item }) => item);
}

export function AlbumGrid(props: CmsComponentProps) {
  const { sectionId } = props;
  const [preview, setPreview] = useState<AlbumItem | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const closePreview = useCallback(() => {
    if (dialogRef.current) {
      closeModal(dialogRef.current);
    }
    setPreview(null);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!preview || !dialog) return undefined;
    openModal(dialog, {
      returnFocus: triggerRef.current,
      lockScroll: true,
      onClose: () => setPreview(null),
    });
    return () => closeModal(dialog);
  }, [preview]);

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.albums.loading"),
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
  const viewLabel = (props.viewLabel as string | undefined) ?? uiText("ui.albums.view");
  const previewLabel = (props.previewLabel as string | undefined) ?? uiText("ui.albums.preview");
  const items = sortAlbums((props.items as AlbumItem[] | undefined) ?? (props.__data as AlbumItem[] | undefined) ?? []);
  if (items.length === 0) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: emptyStyle },
      (props.emptyMessage as string) ?? uiText("ui.albums.empty"),
    );
  }

  const actionStyle = {
    color: css.accent,
    background: "none",
    border: "none",
    padding: 0,
    cursor: "pointer",
    fontSize: "0.875rem",
  };

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? uiText("ui.albums.label") },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    createElement(
      "div",
      { style: gridStyle("260px") },
      ...items.map((album) =>
        createElement(
          "article",
          { key: album.id, style: cardStyle, "data-album-id": album.id },
          album.cover
            ? createElement("img", {
                ...imageAttributes(album.cover, {
                  width: 640,
                  height: 384,
                  sizes: "(max-width: 768px) 100vw, 33vw",
                  loader: props.imageLoader,
                }),
                alt: album.name,
                style: { width: "100%", height: "12rem", objectFit: "cover" as const },
              })
            : null,
          createElement(
            "div",
            { style: { padding: "1rem", display: "grid", gap: "0.5rem" } },
            createElement("h3", { style: { margin: 0, fontSize: "1rem", fontWeight: 600 } }, album.name),
            album.date
              ? createElement("p", { style: { margin: 0, fontSize: "0.75rem", color: css.textMuted } }, album.date)
              : null,
            createElement(
              "div",
              { style: { display: "flex", gap: "1rem" } },
              album.link
                ? createElement(
                    "a",
                    { href: safeHref(album.link), target: "_blank", rel: "noopener noreferrer", style: actionStyle },
                    viewLabel,
                  )
                : null,
              album.cover
                ? createElement(
                    "button",
                    {
                      type: "button",
                      onClick: (event: { currentTarget: HTMLButtonElement }) => {
                        triggerRef.current = event.currentTarget;
                        setPreview(album);
                      },
                      style: actionStyle,
                    },
                    previewLabel,
                  )
                : null,
            ),
          ),
        ),
      ),
    ),
    // A native modal <dialog> that exists only while a preview is open: the closed server HTML is unchanged.
    preview
      ? createElement(
          "dialog",
          {
            ref: dialogRef,
            "data-album-preview": sectionId,
            "aria-label": preview.name,
            style: {
              position: "fixed",
              inset: 0,
              margin: "auto",
              background: "transparent",
              border: "none",
              maxWidth: "90vw",
              maxHeight: "90vh",
              padding: 0,
              overflow: "visible",
            },
          },
          createElement("style", null, "dialog[data-album-preview]::backdrop{background:rgba(0,0,0,0.75)}"),
          createElement(
            "div",
            { style: { position: "relative" as const } },
            createElement("img", {
              src: preview.cover,
              alt: preview.name,
              style: { maxWidth: "90vw", maxHeight: "85vh", display: "block" },
            }),
            createElement(
              "button",
              {
                type: "button",
                "aria-label": uiText("ui.dialog.close"),
                onClick: closePreview,
                style: {
                  position: "absolute" as const,
                  top: "0.5rem",
                  right: "0.5rem",
                  ...actionStyle,
                  color: "#fff",
                  fontSize: "1.5rem",
                },
              },
              "×",
            ),
          ),
        )
      : null,
  );
}
