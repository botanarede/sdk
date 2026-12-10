/**
 * StructuredData — meta component for JSON-LD output.
 *
 * Renders a <script type="application/ld+json"> element with schema data.
 * Does not produce visible output. Handles loading/error/empty gracefully.
 */
import { createElement } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { isLoading, isError } from "./helpers.js";

/**
 * Safely serialize JSON for embedding in a script tag.
 * Replaces characters that could break out of the script context.
 */
function safeJsonSerialize(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export function StructuredData(props: CmsComponentProps) {
  const { sectionId } = props;

  if (isLoading(props)) return null;

  if (isError(props)) {
    console.warn(`[StructuredData] Error state for section "${sectionId}": ${props.__error}`);
    return null;
  }

  const type = props.type as string | undefined;
  const schemaData = props.schemaData as Record<string, unknown> | undefined;

  if (!schemaData && !type) return null;

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    ...(type ? { "@type": type } : {}),
    ...schemaData,
  };

  return createElement("script", {
    type: "application/ld+json",
    "data-section-id": sectionId,
    dangerouslySetInnerHTML: { __html: safeJsonSerialize(data) },
  });
}
