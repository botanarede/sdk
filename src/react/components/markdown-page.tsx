/**
 * MarkdownPage — content component with content binding.
 *
 * Renders content passed through props or data binding. The render engine closed the
 * former `dangerouslySetInnerHTML` sink: content is never parsed as HTML. With a
 * `renderMarkdown` prop (the SDK render engine passes its react-markdown
 * renderer, no raw HTML, as `CmsMarkdown`) the content is rendered as Markdown;
 * without one it is shown as escaped text. The entry keeps React as its only
 * package dependency.
 */
import { createElement, type ReactNode } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import {
  isLoading,
  isError,
  getErrorMessage,
  css,
  sectionStyle,
  loadingStyle,
  errorStyle,
  emptyStyle,
} from "./helpers.js";

export function MarkdownPage(props: CmsComponentProps) {
  const { sectionId } = props;

  if (isLoading(props)) {
    return createElement(
      "article",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.page.loading"),
    );
  }

  if (isError(props)) {
    return createElement(
      "div",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  // Content binding delivers rendered HTML via __content or content prop
  const content = (props.__content as string) ?? (props.content as string) ?? "";
  const className = props.className as string | undefined;

  if (!content) {
    return createElement("article", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.page.empty"));
  }

  const articleStyle = {
    ...sectionStyle,
    maxWidth: "65ch",
    margin: "0 auto",
    lineHeight: "1.75",
    color: css.text,
  };

  const renderMarkdown = props.renderMarkdown as ((markdown: string) => ReactNode) | undefined;
  return createElement(
    "article",
    { "data-section-id": sectionId, className, style: articleStyle },
    renderMarkdown ? renderMarkdown(content) : content,
  );
}
