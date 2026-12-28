/**
 * HeroCarousel — section component with slides.
 *
 * Renders a hero carousel with slides, optional overlay, and auto-advance.
 * Respects prefers-reduced-motion: disables auto-advance and transitions.
 * Keyboard accessible: left/right arrows navigate slides.
 *
 * A thin React adapter over the framework-free `/interactions` core: the autoplay controller (timer, pause, hold on
 * hover and focus, reduced motion) and the slide transition port (view transition or plain CSS). With autoplay on, a
 * pause and play button appears after hydration; the server markup does not change. The optional `transition` prop
 * (`fade`, `slide`, `none`) picks how a slide change looks; without it the original markup and behaviour stay.
 */
import { createElement, useState, useEffect, useCallback, useRef } from "react";
import type { FocusEvent, KeyboardEvent, ReactNode } from "react";
import { safeHref } from "../../core/safe-href.js";
import { createAutoplayController } from "../../interactions/autoplay.js";
import { cssTransitionAdapter, selectSlideTransition } from "../../interactions/slide-transition.js";
import type { SlideTransitionPort } from "../../interactions/slide-transition.js";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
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

type CarouselTransition = "fade" | "slide" | "none";

/** `1` when `to` follows `from` (the end side), `-1` when it precedes it, with the wrap-around counted as adjacent. */
function directionOf(from: number, to: number, count: number): 1 | -1 {
  if (to === (from + 1) % count) return 1;
  if (to === (from - 1 + count) % count) return -1;
  return to > from ? 1 : -1;
}

const MOTION_DURATION = "var(--cms-motion-duration-slow, 500ms)";
const MOTION_EASING = "var(--cms-motion-ease-standard, ease-in-out)";

export function HeroCarousel(props: CmsComponentProps) {
  const { sectionId } = props;
  const [currentSlide, setCurrentSlide] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [port, setPort] = useState<SlideTransitionPort>(cssTransitionAdapter);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef<(() => void) | null>(null);
  const currentRef = useRef(0);
  const advanceRef = useRef<() => void>(() => undefined);

  const slides = (props.slides as CarouselSlide[] | undefined) ?? [];
  const autoplay = (props.autoplay as boolean | undefined) ?? true;
  const interval = (props.interval as number | undefined) ?? 5000;
  const overlay = props.overlay as HeroOverlay | undefined;
  const height = (props.height as string) ?? "60vh";
  const arrows = (props.arrows as boolean | undefined) ?? false;
  const dots = (props.dots as boolean | undefined) ?? true;
  const prevLabel = (props.prevLabel as string | undefined) ?? uiText("ui.carousel.previous");
  const nextLabel = (props.nextLabel as string | undefined) ?? uiText("ui.carousel.next");
  const pauseLabel = (props.pauseLabel as string | undefined) ?? uiText("ui.carousel.pause");
  const playLabel = (props.playLabel as string | undefined) ?? uiText("ui.carousel.play");
  const transition = props.transition as CarouselTransition | undefined;
  const autoplaying = autoplay && slides.length > 1;

  // The controller owns the timer, the pause, the hover and focus holds and the reduced-motion preference.
  const [controller] = useState(() =>
    createAutoplayController({ interval, enabled: autoplaying, onAdvance: () => advanceRef.current() }),
  );

  useEffect(() => {
    const off = controller.subscribe((state) => {
      setReducedMotion(state.reducedMotion);
      setUserPaused(state.userPaused);
    });
    controller.start();
    setReducedMotion(controller.state().reducedMotion);
    setPort(selectSlideTransition());
    setMounted(true);
    return () => {
      off();
      controller.stop();
    };
  }, [controller]);

  useEffect(() => {
    controller.configure({ interval, enabled: autoplaying });
  }, [controller, interval, autoplaying]);

  // Clamp currentSlide when slides array shrinks
  useEffect(() => {
    if (slides.length > 0 && currentSlide >= slides.length) {
      setCurrentSlide(slides.length - 1);
    }
  }, [slides.length, currentSlide]);

  // A view transition waits for the new slide to be in the DOM before it captures it.
  useEffect(() => {
    currentRef.current = currentSlide;
    pendingRef.current?.();
    pendingRef.current = null;
  }, [currentSlide]);
  useEffect(() => () => pendingRef.current?.(), []);

  const viewTransition = mounted && !reducedMotion && port.drives === "view-transition";

  const changeSlide = useCallback(
    (next: number) => {
      const from = currentRef.current;
      if (next === from) return;
      const target = viewportRef.current;
      if (!target || (transition !== "fade" && transition !== "slide") || reducedMotion) {
        setCurrentSlide(next);
        return;
      }
      port.run(
        () =>
          new Promise<void>((resolve) => {
            if (currentRef.current === next) return resolve();
            pendingRef.current?.();
            pendingRef.current = resolve;
            setCurrentSlide(next);
          }),
        { kind: transition, target, direction: directionOf(from, next, slides.length) },
      );
    },
    [port, reducedMotion, slides.length, transition],
  );

  advanceRef.current = () => changeSlide((currentRef.current + 1) % Math.max(slides.length, 1));

  const goToSlide = useCallback(
    (index: number) => {
      changeSlide(index);
      // Manual navigation restarts the countdown.
      controller.restart();
    },
    [changeSlide, controller],
  );

  /** The picture and the caption of one slide; `priority` loads the image eagerly. */
  const slideContent = (slide: CarouselSlide, priority: boolean): ReactNode[] => [
    createElement(
      "picture",
      null,
      slide.mobileImage
        ? createElement("source", {
            media: "(max-width: 768px)",
            srcSet:
              imageAttributes(slide.mobileImage, { width: 768, height: 1024, loader: props.imageLoader }).srcSet ??
              slide.mobileImage,
            sizes: "100vw",
          })
        : null,
      createElement("img", {
        ...imageAttributes(slide.desktopImage, { width: 1920, height: 1080, priority, loader: props.imageLoader }),
        alt: slide.alt,
        style: { width: "100%", height: "100%", objectFit: "cover" as const },
      }),
    ),
    slide.caption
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
          slide.caption,
        )
      : null,
  ];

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
      uiText("ui.carousel.loading"),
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
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.carousel.empty"));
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
    transition: reducedMotion || transition === "none" ? "none" : "opacity 0.5s ease-in-out",
  };

  // `fade` and `slide` keep every slide in the DOM; the change is a CSS transition on the motion tokens, or a view
  // transition where the browser has one (then the CSS transition is off so the two do not stack).
  const stacked = transition === "fade" || transition === "slide";
  const shown = Math.min(currentSlide, slides.length - 1);
  const motionTransition = (property: string): string =>
    reducedMotion || viewTransition ? "none" : `${property} ${MOTION_DURATION} ${MOTION_EASING}`;

  const pauseStyle = {
    position: "absolute" as const,
    top: "1rem",
    right: "1rem",
    zIndex: 10,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "2.5rem",
    height: "2.5rem",
    borderRadius: "50%",
    border: `1px solid ${css.border}`,
    background: css.surface,
    color: css.text,
    cursor: "pointer",
    padding: 0,
  };

  const stackedSlide = (slide: CarouselSlide, index: number, active: boolean): ReactNode =>
    createElement(
      "div",
      {
        key: index,
        role: "group",
        "aria-roledescription": uiText("ui.carousel.slide"),
        "aria-label": uiText("ui.carousel.position", undefined, { current: index + 1, total: slides.length }),
        ...(active ? {} : { "aria-hidden": true }),
        style:
          transition === "slide"
            ? { position: "relative" as const, flex: "0 0 100%", height: "100%" }
            : {
                position: "absolute" as const,
                inset: 0,
                opacity: active ? 1 : 0,
                transition: motionTransition("opacity"),
              },
      },
      ...slideContent(slide, index === 0),
    );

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
      "aria-label": uiText("ui.carousel.label"),
      tabIndex: 0,
      onKeyDown: handleKeyDown,
      // Autoplay waits while the pointer is over the carousel or focus is inside it.
      onMouseEnter: () => controller.hold("hover", true),
      onMouseLeave: () => controller.hold("hover", false),
      onFocus: () => controller.hold("focus", true),
      onBlur: (e: FocusEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) controller.hold("focus", false);
      },
    },
    // Pause and play: after hydration only, so the server markup is unchanged. It is first in focus order.
    mounted && autoplaying && !reducedMotion
      ? createElement(
          "button",
          {
            type: "button",
            "aria-label": userPaused ? playLabel : pauseLabel,
            "aria-pressed": userPaused,
            onClick: () => (userPaused ? controller.play() : controller.pause()),
            style: pauseStyle,
          },
          createElement(
            "svg",
            {
              width: 18,
              height: 18,
              viewBox: "0 0 24 24",
              fill: "currentColor",
              role: "presentation",
              focusable: false,
            },
            userPaused
              ? createElement("path", { d: "M8 5v14l11-7z" })
              : createElement("path", { d: "M6 5h4v14H6zM14 5h4v14h-4z" }),
          ),
        )
      : null,
    // Slides
    stacked
      ? createElement(
          "div",
          { ref: viewportRef, style: { position: "absolute" as const, inset: 0, overflow: "hidden" } },
          transition === "slide"
            ? createElement(
                "div",
                {
                  style: {
                    display: "flex",
                    width: "100%",
                    height: "100%",
                    transform: `translateX(${-shown * 100}%)`,
                    transition: motionTransition("transform"),
                  },
                },
                ...slides.map((slide, index) => stackedSlide(slide, index, index === shown)),
              )
            : createElement(
                "div",
                { style: { position: "absolute" as const, inset: 0 } },
                ...slides.map((slide, index) => stackedSlide(slide, index, index === shown)),
              ),
        )
      : // Current slide image
        createElement(
          "div",
          {
            role: "group",
            "aria-roledescription": uiText("ui.carousel.slide"),
            "aria-label": uiText("ui.carousel.position", undefined, {
              current: currentSlide + 1,
              total: slides.length,
            }),
            style: { ...slideStyle, opacity: 1 },
          },
          ...slideContent(currentSlideData, true),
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
                  href: safeHref(overlay.ctaHref),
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
                      href: safeHref(action.href),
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
          { style: dotContainerStyle, role: "tablist", "aria-label": uiText("ui.carousel.slides") },
          ...slides.map((_, index) =>
            createElement("button", {
              key: index,
              role: "tab",
              "aria-selected": index === currentSlide,
              "aria-label": uiText("ui.carousel.goTo", undefined, { number: index + 1 }),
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
