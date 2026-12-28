/**
 * MediaGallery — section component with media items.
 *
 * Renders media items (videos) in a responsive grid with poster images.
 * Keyboard-accessible media controls with focus management.
 */
import { createElement, useState, useEffect, useRef } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import { moveFocusTo } from "../../interactions/focus.js";
import {
  isLoading,
  isError,
  getErrorMessage,
  sectionStyle,
  headingStyle,
  loadingStyle,
  errorStyle,
  emptyStyle,
  gridStyle,
  cardStyle,
} from "./helpers.js";

interface MediaItem {
  title: string;
  poster: string;
  videoUrl?: string;
}

export function MediaGallery(props: CmsComponentProps) {
  const { sectionId } = props;
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const iframeRefs = useRef<Map<string, HTMLIFrameElement | null>>(new Map());

  // Move focus to iframe when video becomes active
  useEffect(() => {
    if (activeVideo) {
      const iframe = iframeRefs.current.get(activeVideo);
      if (iframe) {
        moveFocusTo(iframe);
      }
    }
  }, [activeVideo]);

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.media.loading"),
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
  const items = (props.items as MediaItem[] | undefined) ?? [];

  if (items.length === 0) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.media.empty"));
  }

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? uiText("ui.media.label") },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    createElement(
      "div",
      { style: gridStyle("280px") },
      ...items.map((item, index) =>
        createElement(
          "div",
          { key: index, style: cardStyle },
          activeVideo === item.videoUrl && item.videoUrl
            ? createElement(
                "div",
                { style: { position: "relative" as const, paddingBottom: "56.25%", height: 0 } },
                createElement("iframe", {
                  ref: (el: HTMLIFrameElement | null) => {
                    if (item.videoUrl) iframeRefs.current.set(item.videoUrl, el);
                  },
                  src: item.videoUrl,
                  style: { position: "absolute" as const, top: 0, left: 0, width: "100%", height: "100%" },
                  allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
                  allowFullScreen: true,
                  title: item.title,
                }),
              )
            : createElement(
                "button",
                {
                  onClick: item.videoUrl ? () => setActiveVideo(item.videoUrl!) : undefined,
                  style: {
                    display: "block",
                    width: "100%",
                    border: "none",
                    padding: 0,
                    cursor: item.videoUrl ? "pointer" : "default",
                    background: "none",
                    position: "relative" as const,
                  },
                  "aria-label": item.videoUrl
                    ? uiText("ui.media.play", undefined, { title: String(item.title) })
                    : item.title,
                  disabled: !item.videoUrl,
                },
                createElement("img", {
                  ...imageAttributes(item.poster, {
                    width: 640,
                    height: 360,
                    sizes: "(max-width: 768px) 100vw, 33vw",
                    loader: props.imageLoader,
                  }),
                  alt: item.title,
                  style: { width: "100%", height: "10rem", objectFit: "cover" as const },
                }),
                item.videoUrl
                  ? createElement(
                      "span",
                      {
                        "aria-hidden": true,
                        style: {
                          position: "absolute" as const,
                          top: "50%",
                          left: "50%",
                          transform: "translate(-50%, -50%)",
                          fontSize: "2rem",
                          color: "#ffffff",
                          textShadow: "0 2px 4px rgba(0,0,0,0.5)",
                        },
                      },
                      "▶",
                    )
                  : null,
              ),
          createElement("p", { style: { padding: "0.75rem", fontSize: "0.875rem", fontWeight: 500 } }, item.title),
        ),
      ),
    ),
  );
}
