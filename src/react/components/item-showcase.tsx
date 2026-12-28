/**
 * ItemShowcase — a collection-bound item list with data-derived tabs and an image carousel.
 *
 * Tabs come from the mapped `group` column in row order; `groupOrder` only reorders groups that exist. The carousel
 * uses the rows that have a mapped image. Colours come from theme tokens only. The two columns stack below the
 * site's 768px breakpoint with the carousel first.
 */
import { createElement, useEffect, useId, useState } from "react";
import type { KeyboardEvent } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import { createAutoplayController } from "../../interactions/autoplay.js";
import { formatItemValue } from "../../interactions/collection-format.js";
import type { ValueFormat } from "../../interactions/collection-format.js";
import { focusTab, tabIndexForKey } from "../../interactions/tabs.js";
import {
  css,
  emptyStyle,
  errorStyle,
  getErrorMessage,
  headingStyle,
  isError,
  isLoading,
  loadingStyle,
  sectionStyle,
} from "./helpers.js";

interface FieldMap {
  readonly title: string;
  readonly description?: string;
  readonly value?: string;
  readonly group?: string;
  readonly image?: string;
  readonly subtitle?: string;
}

type Row = Readonly<Record<string, unknown>>;

const DEFAULT_FIELD_MAP: FieldMap = {
  title: "title",
  description: "description",
  value: "value",
  group: "group",
  image: "image",
  subtitle: "subtitle",
};

const LAYOUT_CSS = [
  ".cms-item-showcase-grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:3rem;align-items:start}",
  ".cms-item-showcase-list{min-width:0}",
  "@media (min-width:769px){.cms-item-showcase[data-carousel-side='end'] [data-showcase-carousel]{order:2}.cms-item-showcase[data-carousel-side='end'] [data-showcase-list]{order:1}}",
  "@media (max-width:768px){.cms-item-showcase-grid{grid-template-columns:minmax(0,1fr);gap:2rem}.cms-item-showcase [data-showcase-carousel]{order:0}.cms-item-showcase [data-showcase-list]{order:1}}",
].join("");

function text(row: Row, field: string | undefined): string | undefined {
  if (!field) return undefined;
  const value = row[field];
  return value === undefined || value === null || value === "" ? undefined : String(value);
}

/** Stable identity for a row's state: a mapped collection row's id, with a content fallback for direct items. */
function rowIdentity(row: Row): string {
  const id = row.id;
  if (typeof id === "string" && id !== "") return `id:${id}`;
  if (typeof id === "number") return `id:${id}`;
  const entries = Object.keys(row)
    .sort()
    .map((key) => [key, row[key]]);
  return `row:${JSON.stringify(entries)}`;
}

/** Distinct groups in row order, with the optional explicit order applied only to values that exist. */
function groupsOf(rows: readonly Row[], groupField: string | undefined, groupOrder: readonly string[]): string[] {
  if (!groupField) return [];
  const present = new Set<string>();
  const ordered: string[] = [];
  for (const row of rows) {
    const group = text(row, groupField);
    if (group !== undefined && !present.has(group)) {
      present.add(group);
      ordered.push(group);
    }
  }
  if (groupOrder.length === 0) return ordered;
  const explicit = [...new Set(groupOrder)].filter((group) => present.has(group));
  return [...explicit, ...ordered.filter((group) => !explicit.includes(group))];
}

export function ItemShowcase(props: CmsComponentProps) {
  const { sectionId } = props;
  const detailsBaseId = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(new Set());
  const [reducedMotion, setReducedMotion] = useState(false);
  const [motionController] = useState(() =>
    createAutoplayController({ interval: 0, enabled: false, onAdvance: () => undefined }),
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const off = motionController.subscribe((state) => setReducedMotion(state.reducedMotion));
    motionController.start();
    setReducedMotion(motionController.state().reducedMotion);
    return () => {
      off();
      motionController.stop();
    };
  }, [motionController]);

  const fieldMap = (props.fieldMap as FieldMap | undefined) ?? DEFAULT_FIELD_MAP;
  const rows = (props.items as Row[] | undefined) ?? (props.__data as Row[] | undefined) ?? [];
  const heading = props.heading as string | undefined;
  const emptyMessage = (props.emptyMessage as string | undefined) ?? uiText("ui.items.empty");
  const detailsLabel = (props.detailsLabel as string | undefined) ?? uiText("ui.items.details");
  const valueFormat = props.valueFormat as ValueFormat | undefined;
  const groupOrder = (props.groupOrder as string[] | undefined) ?? [];
  const carouselMode = (props.carousel as "items" | "none" | undefined) ?? "items";
  const carouselSide = (props.carouselSide as "start" | "end" | undefined) ?? "start";
  const cardSurface = props.cardSurface as string | undefined;

  const groups = groupsOf(rows, fieldMap.group, groupOrder);
  const currentTab = Math.min(activeIndex, Math.max(0, groups.length - 1));
  const activeGroup = groups[currentTab];
  const visibleRows =
    activeGroup === undefined ? rows : rows.filter((row) => text(row, fieldMap.group) === activeGroup);
  const slides = rows
    .map((row, index) => ({ row, index, image: text(row, fieldMap.image) }))
    .filter((entry): entry is { row: Row; index: number; image: string } => entry.image !== undefined);
  const currentSlide = Math.min(slideIndex, Math.max(0, slides.length - 1));
  const showCarousel = carouselMode === "items" && slides.length > 0;

  const moveTab = (to: number) => {
    setActiveIndex(to);
    focusTab(sectionId, to);
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const { key } = event;
    const to = tabIndexForKey(key, currentTab, groups.length);
    if (to === undefined) return;
    event.preventDefault();
    if (to !== currentTab) moveTab(to);
  };

  const onCarouselKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const { key } = event;
    const to = tabIndexForKey(key, currentSlide, slides.length);
    if (to === undefined) return;
    event.preventDefault();
    setSlideIndex(to);
  };

  const toggleRow = (identity: string) =>
    setOpenRows((current) => {
      const next = new Set(current);
      if (next.has(identity)) next.delete(identity);
      else next.add(identity);
      return next;
    });

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.items.loading"),
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  const tabStyle = (active: boolean) => ({
    flex: 1,
    padding: "0.75rem 0.5rem",
    border: "none",
    borderRight: `1px solid ${css.border}`,
    background: active ? css.accent : css.surface,
    color: active ? css.accentContrast : css.text,
    cursor: "pointer",
    fontSize: "0.9375rem",
    whiteSpace: "nowrap" as const,
  });

  const carousel = showCarousel
    ? createElement(
        "div",
        {
          key: "carousel",
          "data-showcase-carousel": true,
          role: "region",
          "aria-roledescription": "carousel",
          "aria-label": heading ? uiText("ui.items.imagesOf", undefined, { heading }) : uiText("ui.items.images"),
          tabIndex: 0,
          onKeyDown: onCarouselKeyDown,
          "data-reduced-motion": reducedMotion,
          style: {
            position: "relative" as const,
            overflow: "hidden",
            borderRadius: "1rem",
            backgroundColor: css.surface,
            border: `1px solid ${css.border}`,
          },
        },
        createElement(
          "div",
          {
            role: "group",
            "aria-roledescription": uiText("ui.carousel.slide"),
            "aria-label": uiText("ui.carousel.position", undefined, {
              current: currentSlide + 1,
              total: slides.length,
            }),
            style: {
              position: "relative" as const,
              opacity: 1,
              transition: reducedMotion ? "none" : "opacity 180ms ease-in-out",
            },
          },
          createElement("img", {
            ...imageAttributes(slides[currentSlide]!.image, {
              width: 710,
              height: 1200,
              sizes: "(max-width: 768px) 100vw, 40vw",
              loader: props.imageLoader,
            }),
            alt: text(slides[currentSlide]!.row, fieldMap.title) ?? "",
            style: {
              display: "block",
              width: "100%",
              height: "37.5rem",
              maxHeight: "37.5rem",
              objectFit: "cover" as const,
            },
          }),
          createElement(
            "div",
            {
              style: {
                position: "absolute" as const,
                inset: "auto 0 0",
                padding: "3.5rem 1.25rem 1.25rem",
                color: css.bg,
                background: `linear-gradient(to top, ${css.text}, transparent)`,
              },
            },
            createElement(
              "p",
              { style: { fontSize: "1.1875rem", fontWeight: 700, margin: "0 0 0.375rem" } },
              text(slides[currentSlide]!.row, fieldMap.title),
            ),
            text(slides[currentSlide]!.row, fieldMap.description)
              ? createElement(
                  "p",
                  { style: { fontSize: "0.875rem", lineHeight: 1.45, margin: 0, maxWidth: "28rem" } },
                  text(slides[currentSlide]!.row, fieldMap.description),
                )
              : null,
          ),
        ),
        slides.length > 1
          ? createElement(
              "button",
              {
                type: "button",
                "aria-label": uiText("ui.items.previousImage"),
                onClick: () => setSlideIndex((currentSlide - 1 + slides.length) % slides.length),
                style: arrowStyle("start"),
              },
              "‹",
            )
          : null,
        slides.length > 1
          ? createElement(
              "button",
              {
                type: "button",
                "aria-label": uiText("ui.items.nextImage"),
                onClick: () => setSlideIndex((currentSlide + 1) % slides.length),
                style: arrowStyle("end"),
              },
              "›",
            )
          : null,
      )
    : null;

  const list = createElement(
    "div",
    {
      key: "list",
      "data-showcase-list": true,
      ...(cardSurface ? { "data-cms-surface": cardSurface } : {}),
      className: "cms-item-showcase-list",
      style: {
        padding: "1.625rem 1.75rem 2rem",
        border: `1px solid ${css.border}`,
        borderRadius: "0.5rem",
        backgroundColor: css.surface,
        color: css.text,
      },
    },
    heading ? createElement("h2", { style: { ...headingStyle, color: css.text } }, heading) : null,
    groups.length > 0
      ? createElement(
          "div",
          {
            role: "tablist",
            "aria-label": heading ?? uiText("ui.items.label"),
            style: {
              display: "flex",
              border: `1px solid ${css.border}`,
              borderRadius: "0.4375rem",
              overflow: "hidden",
              marginBottom: "1.5rem",
            },
          },
          ...groups.map((group, index) =>
            createElement(
              "button",
              {
                key: group,
                id: `${sectionId}-tab-${index}`,
                type: "button",
                role: "tab",
                "aria-selected": index === currentTab,
                "aria-controls": `${sectionId}-panel`,
                tabIndex: index === currentTab ? 0 : -1,
                onClick: () => setActiveIndex(index),
                onKeyDown: onTabKeyDown,
                style: {
                  ...tabStyle(index === currentTab),
                  ...(index === groups.length - 1 ? { borderRight: "none" } : {}),
                },
              },
              group,
            ),
          ),
        )
      : null,
    createElement(
      "div",
      {
        key: currentTab,
        id: `${sectionId}-panel`,
        role: groups.length > 0 ? "tabpanel" : undefined,
        "aria-labelledby": groups.length > 0 ? `${sectionId}-tab-${currentTab}` : undefined,
      },
      visibleRows.length === 0
        ? createElement("p", { style: emptyStyle }, emptyMessage)
        : createElement(
            "ul",
            { style: { listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.25rem" } },
            ...visibleRows.map((row, index) => {
              const title = text(row, fieldMap.title) ?? "";
              const subtitle = text(row, fieldMap.subtitle);
              const description = text(row, fieldMap.description);
              const value = fieldMap.value ? row[fieldMap.value] : undefined;
              const identity = rowIdentity(row);
              const panelId = `${detailsBaseId}-details-${index}`;
              const expanded = openRows.has(identity);
              return createElement(
                "li",
                {
                  key: `${identity}-${index}`,
                  style: {
                    border: `1px solid ${css.border}`,
                    borderRadius: "0.4375rem",
                    padding: "0.875rem 1.125rem",
                  },
                },
                createElement(
                  "div",
                  { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1.5rem" } },
                  createElement(
                    "div",
                    null,
                    createElement("strong", { style: { display: "block", fontWeight: 500 } }, title),
                    subtitle
                      ? createElement(
                          "span",
                          {
                            style: {
                              display: "block",
                              marginTop: "0.125rem",
                              fontSize: "0.875rem",
                              color: css.textMuted,
                            },
                          },
                          subtitle,
                        )
                      : null,
                  ),
                  createElement(
                    "span",
                    { style: { display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 } },
                    value !== undefined
                      ? createElement(
                          "span",
                          { style: { color: css.accent, fontWeight: 700, whiteSpace: "nowrap" as const } },
                          formatItemValue(value, valueFormat),
                        )
                      : null,
                    description
                      ? createElement(
                          "button",
                          {
                            type: "button",
                            "aria-label": `${detailsLabel}: ${title}`,
                            "aria-expanded": expanded,
                            "aria-controls": panelId,
                            onClick: () => toggleRow(identity),
                            style: {
                              border: "none",
                              background: "none",
                              color: css.accent,
                              cursor: "pointer",
                              padding: "0.25rem",
                              fontSize: "0.875rem",
                            },
                          },
                          detailsLabel,
                        )
                      : null,
                  ),
                ),
                description
                  ? createElement(
                      "div",
                      {
                        id: panelId,
                        role: "region",
                        "aria-labelledby": `${panelId}-label`,
                        hidden: !expanded,
                        style: {
                          margin: "0.625rem 0 0",
                          fontSize: "0.9375rem",
                          lineHeight: 1.45,
                          color: css.textMuted,
                        },
                      },
                      createElement("span", { id: `${panelId}-label`, hidden: true }, `${detailsLabel}: ${title}`),
                      description,
                    )
                  : null,
              );
            }),
          ),
    ),
  );

  return createElement(
    "section",
    {
      "data-section-id": sectionId,
      className: "cms-item-showcase",
      "data-carousel-side": carouselSide,
      style: sectionStyle,
      "aria-label": heading ?? uiText("ui.items.label"),
    },
    createElement("style", null, LAYOUT_CSS),
    createElement(
      "div",
      {
        className: "cms-item-showcase-grid",
        style: showCarousel ? undefined : { gridTemplateColumns: "minmax(0, 1fr)" },
      },
      carousel,
      list,
    ),
  );
}

function arrowStyle(side: "start" | "end") {
  return {
    position: "absolute" as const,
    top: "50%",
    [side === "start" ? "left" : "right"]: "1rem",
    transform: "translateY(-50%)",
    zIndex: 2,
    display: "grid",
    placeItems: "center",
    width: "2.125rem",
    height: "2.125rem",
    borderRadius: "50%",
    border: "none",
    background: css.accent,
    color: css.accentContrast,
    cursor: "pointer",
    fontSize: "1.625rem",
    lineHeight: 1,
  };
}
