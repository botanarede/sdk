/**
 * FaqAccordion — question/answer list whose answers expand and collapse
 * independently, plus the matching schema.org FAQPage JSON-LD built from
 * the same items so the page and its structured data never disagree.
 */
import { createElement, useId, useState } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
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

interface FaqItem {
  question: string;
  answer: string;
}

/** FAQPage JSON-LD, safe to inline in a script element. */
export function faqJsonLd(items: readonly FaqItem[]): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  }).replace(/</g, "\\u003c");
}

export function FaqAccordion(props: CmsComponentProps) {
  const { sectionId } = props;
  const baseId = useId();
  const [open, setOpen] = useState<ReadonlySet<number>>(() => {
    if (props.defaultOpen !== "all") return new Set();
    const initialItems = (props.items as FaqItem[] | undefined) ?? (props.__data as FaqItem[] | undefined) ?? [];
    return new Set(initialItems.map((_, index) => index));
  });

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.faq.loading"),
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
  const variant = (props.variant as "accordion" | "cards" | undefined) ?? "accordion";
  const cards = variant === "cards";
  const items = (props.items as FaqItem[] | undefined) ?? (props.__data as FaqItem[] | undefined) ?? [];
  if (items.length === 0) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: emptyStyle },
      (props.emptyMessage as string) ?? uiText("ui.faq.empty"),
    );
  }

  const toggle = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  return createElement(
    "section",
    {
      "data-section-id": sectionId,
      style: sectionStyle,
      "aria-label": heading ?? uiText("ui.faq.label"),
      ...(props.variant ? { "data-variant": variant } : {}),
      ...(props.defaultOpen ? { "data-default-open": props.defaultOpen as string } : {}),
    },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    ...items.map((item, index) => {
      const expanded = open.has(index);
      const buttonId = `${baseId}-q${index}`;
      const panelId = `${baseId}-a${index}`;
      return createElement(
        "div",
        {
          key: buttonId,
          style: cards
            ? {
                border: `1px solid ${css.border}`,
                borderRadius: "0.5rem",
                backgroundColor: css.surface,
                padding: "0 1rem",
                marginBottom: "0.75rem",
              }
            : { borderBottom: `1px solid ${css.border}` },
        },
        createElement(
          "h3",
          {
            style: {
              margin: 0,
              fontSize: cards ? "1.125rem" : "1rem",
              ...(cards ? { fontFamily: "var(--cms-font-heading)" } : {}),
            },
          },
          createElement(
            "button",
            {
              type: "button",
              id: buttonId,
              "aria-expanded": expanded,
              "aria-controls": panelId,
              onClick: () => toggle(index),
              style: {
                width: "100%",
                textAlign: "left" as const,
                padding: "0.75rem 0",
                background: "none",
                border: "none",
                color: css.text,
                fontWeight: 600,
                cursor: "pointer",
              },
            },
            item.question,
          ),
        ),
        createElement(
          "div",
          {
            id: panelId,
            role: "region",
            "aria-labelledby": buttonId,
            hidden: !expanded,
            style: { paddingBottom: "0.75rem", color: css.textMuted },
          },
          item.answer,
        ),
      );
    }),
    // A page that declares FAQPage itself (e.g. so it is in the prerendered
    // HTML while this list sits in an inactive tab) turns this one off.
    props.structuredData === false
      ? null
      : createElement("script", { type: "application/ld+json", dangerouslySetInnerHTML: { __html: faqJsonLd(items) } }),
  );
}
