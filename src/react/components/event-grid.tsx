/**
 * EventGrid — section component with collection binding support.
 *
 * Renders a responsive grid of event cards. Supports collection binding
 * (items come from data port) and direct props.
 */
import { createElement } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import { isPlainCssValue } from "../../core/css-value.js";
import { safeHref } from "../../core/safe-href.js";
import { icon } from "./icons.js";
import type { IconName } from "./icons.js";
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
  externalLinkProps,
} from "./helpers.js";

interface EventItem {
  id: string;
  title: string;
  date: string;
  time?: string;
  image?: string;
  description?: string;
  location?: string;
  link?: string;
}

/** A calendar day without a time, `YYYY-MM-DD`: it names the same day in every time zone. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Stored date as a day in `locale`/`timeZone`; unchanged when no locale is
 * configured or the value does not parse. A date-only value (`YYYY-MM-DD`) is a
 * calendar day, so it shows as that day in any `timeZone` instead of shifting
 * with the UTC midnight it parses to.
 */
export function formatEventDate(value: string, locale?: string, timeZone?: string): string {
  if (!locale) return value;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Intl.DateTimeFormat(locale, {
    timeZone: DATE_ONLY.test(value) ? "UTC" : timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(parsed));
}

/** Decorative icon before a line of text; the text carries the meaning. */
function iconSpan(name: IconName) {
  return createElement(
    "span",
    { "aria-hidden": true, style: { display: "inline-block", verticalAlign: "-0.15em", marginRight: "0.25rem" } },
    icon(name, 14),
  );
}

/** Analytics hook for a ticket click: one `dataLayer` entry (a plain event object). */
function pushTicketEvent(eventName: string, item: EventItem): void {
  if (typeof window === "undefined") return;
  const host = window as unknown as { dataLayer?: unknown[] };
  host.dataLayer = host.dataLayer ?? [];
  host.dataLayer.push({ event: eventName, event_id: item.id, event_title: item.title });
}

/** Options of the schema.org events an EventGrid can emit. */
export interface EventStructuredData {
  /** schema.org type, e.g. `Event` or `MusicEvent`. */
  readonly type: string;
  /** Page the events are listed on. */
  readonly url?: string;
  /** Place object for every event; defaults to a Place named after the item's location. */
  readonly location?: unknown;
  readonly organizer?: unknown;
  /** When set, each event names a performer of this type after the event title (e.g. `MusicGroup`). */
  readonly performerType?: string;
  /** Currency of the ticket offer (the item's link). */
  readonly currency?: string;
}

/** `-03:00`-style offset of `timeZone` at `date` (`Z` for UTC). */
function zoneOffset(date: Date, timeZone: string): string {
  const name =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(date)
      .find((p) => p.type === "timeZoneName")?.value ?? "";
  const match = /GMT([+-]\d{2}):?(\d{2})?/.exec(name);
  return match ? `${match[1]}:${match[2] ?? "00"}` : "Z";
}

/** One schema.org event per item, starting at the item's day and time in `timeZone`. */
export function eventJsonLd(
  items: readonly EventItem[],
  options: EventStructuredData,
  timeZone = "UTC",
): Record<string, unknown>[] {
  return items.map((item) => {
    const parsed = Date.parse(item.date);
    let startDate = item.date;
    if (!Number.isNaN(parsed)) {
      // A date-only value is the calendar day itself; its offset is read at noon UTC of that day.
      // shortcut: a zone that changes offset within that day gets the offset of noon UTC, upgrade if such a venue appears.
      const dateOnly = DATE_ONLY.test(item.date);
      const day = dateOnly
        ? new Date(parsed).toISOString().slice(0, 10)
        : new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
            new Date(parsed),
          );
      const time = item.time && /^\d{2}:\d{2}$/.test(item.time) ? item.time : "00:00";
      const instant = dateOnly ? new Date(parsed + 12 * 3_600_000) : new Date(parsed);
      startDate = `${day}T${time}:00${zoneOffset(instant, timeZone)}`;
    }
    const location = options.location ?? (item.location ? { "@type": "Place", name: item.location } : undefined);
    return {
      "@context": "https://schema.org",
      "@type": options.type,
      name: item.title,
      startDate,
      ...(item.description ? { description: item.description } : {}),
      ...(item.image ? { image: item.image } : {}),
      ...(options.url ? { url: options.url } : {}),
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      ...(location ? { location } : {}),
      ...(options.organizer ? { organizer: options.organizer } : {}),
      ...(options.performerType ? { performer: { "@type": options.performerType, name: item.title } } : {}),
      ...(item.link
        ? {
            offers: {
              "@type": "Offer",
              url: item.link,
              availability: "https://schema.org/InStock",
              ...(options.currency ? { priceCurrency: options.currency } : {}),
            },
          }
        : {}),
    };
  });
}

export function EventGrid(props: CmsComponentProps) {
  const { sectionId } = props;

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.events.loading"),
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
  const emptyMessage = (props.emptyMessage as string) ?? uiText("ui.events.empty");
  // Collection binding: items from __data or direct prop
  const items = (props.items as EventItem[] | undefined) ?? (props.__data as EventItem[] | undefined) ?? [];
  // A ticket button appears only when the tenant names it.
  const ticketLabel = props.ticketLabel as string | undefined;
  const ticketEvent = (props.ticketEvent as string | undefined) ?? "ticket_click";
  const locale = props.locale as string | undefined;
  const timeZone = props.timeZone as string | undefined;
  const structuredData = props.structuredData as EventStructuredData | undefined;
  const moreLink = props.moreLink as { label: string; href: string } | undefined;
  const moreLinkAtBottom = props.moreLinkPosition === "bottom";
  // Look options, all absent by default (the markup is then unchanged): title colours, an italic card title, a
  // full-width uppercase card button and the "more" link drawn as a button.
  // A colour that is not a plain CSS value is ignored (the default stays): `renderRelease` does not run the contract.
  const titleColor = isPlainCssValue(props.titleColor) ? props.titleColor : undefined;
  const cardTitleColor = isPlainCssValue(props.cardTitleColor) ? props.cardTitleColor : undefined;
  const cardTitleItalic = props.cardTitleItalic === true;
  const blockTicketButton = props.ticketButton === "block";
  const stackedMeta = props.metaLayout === "stacked";
  const cardSize = props.cardSize as "auto" | "wide" | "full" | undefined;
  const imageAspect = (props.imageAspect as "auto" | "landscape" | "portrait" | "tall" | undefined) ?? "auto";
  const cardGridStyle =
    cardSize === "wide"
      ? { ...gridStyle("300px"), gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))" }
      : cardSize === "full"
        ? { ...gridStyle("300px"), gridTemplateColumns: "minmax(0, 1fr)" }
        : gridStyle("300px");
  const aspectRatio =
    imageAspect === "landscape"
      ? "4 / 3"
      : imageAspect === "portrait"
        ? "3 / 4"
        : imageAspect === "tall"
          ? "2 / 3"
          : undefined;
  const moreLinkLinkStyle =
    props.moreLinkVariant === "button"
      ? {
          display: "inline-block",
          padding: "0.5rem 1rem",
          borderRadius: "0.375rem",
          backgroundColor: css.accent,
          color: css.accentContrast,
          fontWeight: 600,
          textDecoration: "none",
        }
      : { color: css.accent, fontWeight: 600 };
  // The link under the grid, centred; with the default position it sits in the heading row instead.
  const bottomLink =
    moreLink && moreLinkAtBottom
      ? createElement(
          "p",
          { style: { textAlign: "center" as const, marginTop: "1.5rem" } },
          createElement(
            "a",
            { href: safeHref(moreLink.href), ...externalLinkProps(moreLink.href), style: moreLinkLinkStyle },
            moreLink.label,
          ),
        )
      : null;
  const headingRow =
    heading || (moreLink && !moreLinkAtBottom)
      ? createElement(
          "div",
          {
            style: {
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: "1rem",
              flexWrap: "wrap" as const,
            },
          },
          heading
            ? createElement(
                "h2",
                { style: titleColor ? { ...headingStyle, color: titleColor } : headingStyle },
                heading,
              )
            : null,
          moreLink && !moreLinkAtBottom
            ? createElement(
                "a",
                { href: safeHref(moreLink.href), ...externalLinkProps(moreLink.href), style: moreLinkLinkStyle },
                moreLink.label,
              )
            : null,
        )
      : null;

  if (items.length === 0) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? uiText("ui.events.label") },
      headingRow,
      createElement("p", { style: emptyStyle }, emptyMessage),
      bottomLink,
    );
  }

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? uiText("ui.events.label") },
    headingRow,
    structuredData
      ? createElement("script", {
          type: "application/ld+json",
          "data-event-structured-data": sectionId,
          dangerouslySetInnerHTML: {
            __html: JSON.stringify(eventJsonLd(items, structuredData, timeZone)).replace(/</g, "\\u003c"),
          },
        })
      : null,
    createElement(
      "div",
      { style: cardGridStyle },
      ...items.map((item) =>
        createElement(
          "article",
          { key: item.id, style: cardStyle },
          item.image
            ? createElement("img", {
                ...imageAttributes(item.image, {
                  width: 640,
                  height: 384,
                  sizes: "(max-width: 768px) 100vw, 33vw",
                  loader: props.imageLoader,
                }),
                alt: item.title,
                style: {
                  width: "100%",
                  height: aspectRatio ? "auto" : "12rem",
                  objectFit: "cover" as const,
                  ...(aspectRatio ? { aspectRatio } : {}),
                },
              })
            : null,
          createElement(
            "div",
            { style: { padding: "1rem" } },
            createElement(
              "h3",
              {
                style: {
                  fontWeight: 600,
                  fontSize: "1rem",
                  marginBottom: "0.5rem",
                  ...(cardTitleColor ? { color: cardTitleColor } : {}),
                  ...(cardTitleItalic ? { fontStyle: "italic" } : {}),
                },
              },
              safeHref(item.link)
                ? createElement(
                    "a",
                    { href: item.link, style: { color: cardTitleColor ?? css.text, textDecoration: "none" } },
                    item.title,
                  )
                : item.title,
            ),
            stackedMeta
              ? createElement(
                  "p",
                  { style: { fontSize: "0.75rem", color: css.textMuted, marginBottom: "0.5rem" } },
                  iconSpan("calendar"),
                  formatEventDate(item.date, locale, timeZone),
                )
              : createElement(
                  "p",
                  { style: { fontSize: "0.75rem", color: css.textMuted, marginBottom: "0.5rem" } },
                  iconSpan("calendar"),
                  formatEventDate(item.date, locale, timeZone),
                  item.time ? " • " : "",
                  item.time ? iconSpan("clock") : null,
                  item.time ?? "",
                ),
            stackedMeta && item.time
              ? createElement(
                  "p",
                  { style: { fontSize: "0.75rem", color: css.textMuted, marginBottom: "0.5rem" } },
                  iconSpan("clock"),
                  item.time,
                )
              : null,
            item.location
              ? createElement(
                  "p",
                  { style: { fontSize: "0.75rem", color: css.textMuted, marginBottom: "0.5rem" } },
                  iconSpan("map-pin"),
                  item.location,
                )
              : null,
            item.description
              ? createElement("p", { style: { fontSize: "0.875rem", color: css.text } }, item.description)
              : null,
            safeHref(item.link) && ticketLabel
              ? createElement(
                  "a",
                  {
                    href: item.link,
                    target: "_blank",
                    rel: "noopener noreferrer",
                    "data-ticket-link": item.id,
                    onClick: () => pushTicketEvent(ticketEvent, item),
                    style: {
                      display: "inline-block",
                      marginTop: "0.75rem",
                      padding: "0.5rem 1rem",
                      background: css.accent,
                      color: css.accentContrast,
                      borderRadius: "4px",
                      textDecoration: "none",
                      fontSize: "0.875rem",
                      ...(blockTicketButton
                        ? {
                            display: "block",
                            boxSizing: "border-box" as const,
                            textAlign: "center" as const,
                            textTransform: "uppercase" as const,
                          }
                        : {}),
                    },
                  },
                  ticketLabel,
                )
              : null,
          ),
        ),
      ),
    ),
    bottomLink,
  );
}
