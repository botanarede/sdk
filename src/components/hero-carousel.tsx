/**
 * HeroCarousel — section component with slides.
 *
 * Renders a hero carousel with slides, optional overlay, and auto-advance.
 * Respects prefers-reduced-motion: disables auto-advance and transitions.
 * Keyboard accessible: left/right arrows navigate slides.
 */
import { createElement, useState, useEffect, useCallback, useRef } from "react";
import type { KeyboardEvent } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { imageAttributes } from "../core/image.js";
import {
  isLoading,
  isError,
  getErrorMessage,
  css,
  loadingStyle,
  errorStyle,
  emptyStyle,
  buttonStyle,
} from "./helpers.js";

interface CarouselSlide {
  desktopImage: string;
  mobileImage?: string;
  alt: string;
  caption?: string;
}

interface HeroOverlay {
  logo?: string;
  logoAlt?: string;
  title?: string;
  tagline?: string;
  ctaLabel?: string;
  ctaHref?: string;
  /** Several call-to-action links; external ones open in a new tab. */
  actions?: { label: string; href: string }[];
  /** Where the overlay text sits; the default is the centre. */
  align?: "center" | "bottom-left";
}

export function HeroCarousel(props: CmsComponentProps) {
  const { sectionId } = props;
  const [currentSlide, setCurrentSlide] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Detect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mql.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  const slides = (props.slides as CarouselSlide[] | undefined) ?? [];
  const autoplay = (props.autoplay as boolean | undefined) ?? true;
  const interval = (props.interval as number | undefined) ?? 5000;
  const overlay = props.overlay as HeroOverlay | undefined;
  const height = (props.height as string) ?? "60vh";
  const arrows = (props.arrows as boolean | undefined) ?? false;
  const dots = (props.dots as boolean | undefined) ?? true;
  const prevLabel = (props.prevLabel as string | undefined) ?? "Previous slide";
  const nextLabel = (props.nextLabel as string | undefined) ?? "Next slide";

  // Clamp currentSlide when slides array shrinks
  useEffect(() => {
    if (slides.length > 0 && currentSlide >= slides.length) {
      setCurrentSlide(slides.length - 1);
    }
  }, [slides.length, currentSlide]);

  // Auto-advance (disabled when reduced motion is preferred)
  useEffect(() => {
    if (!autoplay || reducedMotion || slides.length <= 1) return;
    intervalRef.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slides.length);
    }, interval);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoplay, reducedMotion, slides.length, interval]);

  const goToSlide = useCallback((index: number) => {
    setCurrentSlide(index);
    // Reset interval on manual navigation
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToSlide((currentSlide - 1 + slides.length) % slides.length);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToSlide((currentSlide + 1) % slides.length);
      }
    },
    [currentSlide, slides.length, goToSlide],
  );

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      "Loading carousel…",
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  if (slides.length === 0) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, "No slides configured.");
  }

  const containerStyle = {
    position: "relative" as const,
    width: "100%",
    height,
    overflow: "hidden",
    backgroundColor: css.surface,
  };

  const slideStyle = {
    position: "absolute" as const,
    inset: 0,
    transition: reducedMotion ? "none" : "opacity 0.5s ease-in-out",
  };

  const overlayStyle = {
    position: "absolute" as const,
    inset: 0,
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center" as const,
    color: "#ffffff",
    background: "linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 100%)",
    padding: "2rem",
  };

  const alignedOverlayStyle =
    overlay?.align === "bottom-left"
      ? {
          ...overlayStyle,
          alignItems: "flex-start",
          justifyContent: "flex-end",
          textAlign: "left" as const,
        }
      : overlayStyle;

  const arrowStyle = (side: "left" | "right") => ({
    position: "absolute" as const,
    top: "50%",
    [side]: "1rem",
    transform: "translateY(-50%)",
    zIndex: 10,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "2.5rem",
    height: "2.5rem",
    border: "none",
    borderRadius: "50%",
    // The theme's `hero.arrows: "light"` overrides these from the page style (the inline style stays byte-identical).
    background: "rgba(0,0,0,0.4)",
    color: "#ffffff",
    cursor: "pointer",
    padding: 0,
  });

  const chevron = (direction: "prev" | "next") =>
    createElement(
      "svg",
      {
        width: 20,
        height: 20,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
        "aria-hidden": true,
        focusable: false,
      },
      createElement("path", { d: direction === "prev" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7" }),
    );

  const dotContainerStyle = {
    position: "absolute" as const,
    bottom: "1rem",
    left: "50%",
    transform: "translateX(-50%)",
    display: "flex",
    gap: "0.5rem",
    zIndex: 10,
  };

  const currentSlideData = slides[Math.min(currentSlide, slides.length - 1)];

  return createElement(
    "section",
    {
      "data-section-id": sectionId,
      "data-reduced-motion": reducedMotion,
      style: containerStyle,
      role: "region",
      "aria-roledescription": "carousel",
      "aria-label": "Hero carousel",
      tabIndex: 0,
      onKeyDown: handleKeyDown,
    },
    // Current slide image
    createElement(
      "div",
      {
        role: "group",
        "aria-roledescription": "slide",
        "aria-label": `Slide ${currentSlide + 1} of ${slides.length}`,
        style: { ...slideStyle, opacity: 1 },
      },
      createElement(
        "picture",
        null,
        currentSlideData.mobileImage
          ? createElement("source", {
              media: "(max-width: 768px)",
              srcSet:
                imageAttributes(currentSlideData.mobileImage, { width: 768, height: 1024, loader: props.imageLoader })
                  .srcSet ?? currentSlideData.mobileImage,
              sizes: "100vw",
            })
          : null,
        createElement("img", {
          ...imageAttributes(currentSlideData.desktopImage, {
            width: 1920,
            height: 1080,
            priority: true,
            loader: props.imageLoader,
          }),
          alt: currentSlideData.alt,
          style: { width: "100%", height: "100%", objectFit: "cover" as const },
        }),
      ),
      currentSlideData.caption
        ? createElement(
            "p",
            {
              style: {
                position: "absolute" as const,
                bottom: "2.5rem",
                left: "50%",
                transform: "translateX(-50%)",
                color: "#ffffff",
                fontSize: "0.875rem",
                textShadow: "0 1px 3px rgba(0,0,0,0.6)",
                zIndex: 5,
              },
            },
            currentSlideData.caption,
          )
        : null,
    ),
    // Overlay
    overlay
      ? createElement(
          "div",
          { style: alignedOverlayStyle },
          overlay.logo
            ? createElement("img", {
                src: overlay.logo,
                alt: overlay.logoAlt ?? "",
                style: { maxHeight: "4rem", marginBottom: "1rem" },
              })
            : null,
          overlay.title
            ? createElement(
                "h1",
                // The theme's `hero.titleColor` and `hero.titleSize` override colour and size from the page style.
                { style: { fontSize: "2.5rem", fontWeight: 700, marginBottom: "0.5rem" } },
                overlay.title,
              )
            : null,
          overlay.tagline
            ? createElement("p", { style: { fontSize: "1.125rem", marginBottom: "1rem" } }, overlay.tagline)
            : null,
          overlay.ctaLabel && overlay.ctaHref
            ? createElement(
                "a",
                {
                  href: overlay.ctaHref,
                  style: { ...buttonStyle, textDecoration: "none", fontSize: "1rem", padding: "0.75rem 1.5rem" },
                },
                overlay.ctaLabel,
              )
            : null,
          overlay.actions && overlay.actions.length > 0
            ? createElement(
                "div",
                { style: { display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" as const } },
                ...overlay.actions.map((action) =>
                  createElement(
                    "a",
                    {
                      key: `${action.href}-${action.label}`,
                      href: action.href,
                      ...(/^https?:\/\//.test(action.href) ? { target: "_blank", rel: "noopener noreferrer" } : {}),
                      style: { ...buttonStyle, textDecoration: "none", fontSize: "1rem", padding: "0.75rem 1.5rem" },
                    },
                    action.label,
                  ),
                ),
              )
            : null,
        )
      : null,
    // Previous and next buttons
    arrows && slides.length > 1
      ? createElement(
          "button",
          {
            type: "button",
            "aria-label": prevLabel,
            onClick: () => goToSlide((currentSlide - 1 + slides.length) % slides.length),
            style: arrowStyle("left"),
          },
          chevron("prev"),
        )
      : null,
    arrows && slides.length > 1
      ? createElement(
          "button",
          {
            type: "button",
            "aria-label": nextLabel,
            onClick: () => goToSlide((currentSlide + 1) % slides.length),
            style: arrowStyle("right"),
          },
          chevron("next"),
        )
      : null,
    // Navigation dots
    dots && slides.length > 1
      ? createElement(
          "div",
          { style: dotContainerStyle, role: "tablist", "aria-label": "Slide navigation" },
          ...slides.map((_, index) =>
            createElement("button", {
              key: index,
              role: "tab",
              "aria-selected": index === currentSlide,
              "aria-label": `Go to slide ${index + 1}`,
              onClick: () => goToSlide(index),
              style: {
                width: "0.75rem",
                height: "0.75rem",
                borderRadius: "50%",
                border: "2px solid #ffffff",
                backgroundColor: index === currentSlide ? "#ffffff" : "transparent",
                cursor: "pointer",
                padding: 0,
              },
            }),
          ),
        )
      : null,
  );
}
