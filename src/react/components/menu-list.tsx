/**
 * MenuList — section component with collection binding: rows (name, price, optional origin, description and image)
 * grouped in tabs.
 *
 * One tab per `tabs` entry shows the rows whose `tabField` value equals the tab's `value`, sorted by `order` then
 * `name`. Tabs follow the ARIA tablist pattern with arrow keys. Which menu a section shows is chosen by its binding
 * query, not by a prop. Colours come from the theme tokens only.
 */
import { createElement, useState } from "react";
import type { KeyboardEvent } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { imageAttributes } from "../../core/image.js";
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
} from "./helpers.js";

interface MenuTab {
  label: string;
  value: string;
}

interface MenuRow {
  name: string;
  price: number;
  origin?: string;
  description?: string;
  image?: string;
  order?: number;
  [field: string]: unknown;
}

/** The price as text: a currency amount when `currency` is set, else the number as given. */
function formatPrice(price: number, locale: string | undefined, currency: string | undefined): string {
  if (!currency) return String(price);
  try {
    // A fixed default locale keeps the server and browser text equal when the document names none.
    return new Intl.NumberFormat(locale ?? "en", { style: "currency", currency }).format(price);
  } catch {
    return String(price);
  }
}

/** `order` ascending (rows without one last), then `name`. */
function compareRows(a: MenuRow, b: MenuRow, locale: string | undefined): number {
  const aOrder = typeof a.order === "number" ? a.order : Number.POSITIVE_INFINITY;
  const bOrder = typeof b.order === "number" ? b.order : Number.POSITIVE_INFINITY;
  if (aOrder !== bOrder) return aOrder < bOrder ? -1 : 1;
  return String(a.name).localeCompare(String(b.name), locale ?? "en");
}

export function MenuList(props: CmsComponentProps) {
  const { sectionId } = props;
  const tabs = (props.tabs as MenuTab[] | undefined) ?? [];
  const [activeIndex, setActiveIndex] = useState(0);

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      "Loading menu…",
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
  const emptyMessage = (props.emptyMessage as string | undefined) ?? "No items to display.";
  const tabField = (props.tabField as string | undefined) ?? "group";
  const locale = props.locale as string | undefined;
  const currency = props.currency as string | undefined;
  const showImages = (props.showImages as boolean | undefined) ?? true;
  const showDescription = (props.showDescription as boolean | undefined) ?? true;
  // Collection binding: rows from __data or direct prop
  const rows = (props.items as MenuRow[] | undefined) ?? (props.__data as MenuRow[] | undefined) ?? [];

  const current = Math.min(activeIndex, Math.max(0, tabs.length - 1));
  const activeTab = tabs[current];
  // Without tabs every row is shown (ordered); with tabs only the active tab's rows.
  const visible = (activeTab ? rows.filter((row) => row[tabField] === activeTab.value) : [...rows]).sort((a, b) =>
    compareRows(a, b, locale),
  );

  const move = (to: number) => {
    setActiveIndex(to);
    document.getElementById(`${sectionId}-tab-${to}`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    let to: number;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") to = (current + 1) % tabs.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") to = (current - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") to = 0;
    else if (event.key === "End") to = tabs.length - 1;
    else return;
    event.preventDefault();
    if (to !== current) move(to);
  };

  const tabButton = {
    padding: "0.75rem 1rem",
    border: "none",
    borderBottom: "2px solid transparent",
    background: "none",
    cursor: "pointer",
    fontSize: "0.875rem",
    fontWeight: 500,
    color: css.textMuted,
    whiteSpace: "nowrap" as const,
  };

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? "Menu" },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    tabs.length > 0
      ? createElement(
          "div",
          {
            role: "tablist",
            "aria-label": heading ?? "Menu",
            style: {
              display: "flex",
              borderBottom: `1px solid ${css.border}`,
              marginBottom: "1rem",
              overflowX: "auto" as const,
            },
          },
          ...tabs.map((tab, index) =>
            createElement(
              "button",
              {
                key: tab.value,
                id: `${sectionId}-tab-${index}`,
                type: "button",
                role: "tab",
                "aria-selected": index === current,
                "aria-controls": `${sectionId}-panel`,
                tabIndex: index === current ? 0 : -1,
                onClick: () => setActiveIndex(index),
                onKeyDown,
                style:
                  index === current ? { ...tabButton, color: css.accent, borderBottomColor: css.accent } : tabButton,
              },
              tab.label,
            ),
          ),
        )
      : null,
    createElement(
      "div",
      {
        // The key makes a new tab a new element, so the motion CSS can fade it in; it adds no markup.
        key: current,
        id: `${sectionId}-panel`,
        role: tabs.length > 0 ? "tabpanel" : undefined,
        "aria-labelledby": tabs.length > 0 ? `${sectionId}-tab-${current}` : undefined,
      },
      visible.length === 0
        ? createElement("p", { style: emptyStyle }, emptyMessage)
        : createElement(
            "ul",
            { style: { listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "1rem" } },
            ...visible.map((row, index) =>
              createElement(
                "li",
                {
                  key: `${row.name}-${index}`,
                  style: {
                    display: "flex",
                    gap: "1rem",
                    alignItems: "flex-start",
                    borderBottom: `1px solid ${css.border}`,
                    paddingBottom: "1rem",
                  },
                },
                showImages && row.image
                  ? createElement("img", {
                      ...imageAttributes(row.image, {
                        width: 160,
                        height: 160,
                        sizes: "80px",
                        loader: props.imageLoader,
                      }),
                      alt: "",
                      style: { width: "5rem", height: "5rem", objectFit: "cover" as const, borderRadius: "0.375rem" },
                    })
                  : null,
                createElement(
                  "div",
                  { style: { flex: 1 } },
                  createElement("p", { style: { fontWeight: 600 } }, row.name),
                  row.origin
                    ? createElement("p", { style: { fontSize: "0.75rem", color: css.textMuted } }, row.origin)
                    : null,
                  showDescription && row.description
                    ? createElement(
                        "p",
                        { style: { fontSize: "0.875rem", color: css.textMuted, marginTop: "0.25rem" } },
                        row.description,
                      )
                    : null,
                ),
                createElement(
                  "p",
                  { style: { fontWeight: 600, whiteSpace: "nowrap" as const } },
                  formatPrice(row.price, locale, currency),
                ),
              ),
            ),
          ),
    ),
  );
}
