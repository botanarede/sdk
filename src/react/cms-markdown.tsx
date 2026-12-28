/**
 * CmsMarkdown — renders Markdown content using react-markdown defaults.
 *
 * Architecture: react-markdown defaults without raw HTML support
 * or a custom processing subsystem.
 *
 * Participates in the same loading/error conventions as other CMS components.
 */
import { createElement } from "react";
import type { ReactNode } from "react";
import Markdown from "react-markdown";
import { uiText } from "../text/index.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Props for the CmsMarkdown component.
 */
export interface CmsMarkdownProps {
  /** Markdown content string */
  readonly content: string | null;
  /** Whether content is currently loading */
  readonly loading?: boolean;
  /** Error that occurred while loading content */
  readonly error?: Error | null;
  /** Optional CSS class name for the container */
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// CmsMarkdown Component
// ---------------------------------------------------------------------------

/**
 * Renders Markdown content using react-markdown with default settings.
 *
 * - No raw HTML support (no rehype-raw plugin)
 * - No custom processing subsystem
 * - Participates in loading/error conventions:
 *   - loading=true → renders loading indicator
 *   - error → renders error state
 *   - content=null → renders nothing (empty state)
 */
export function CmsMarkdown({ content, loading = false, error = null, className }: CmsMarkdownProps): ReactNode {
  // Loading state
  if (loading) {
    return createElement(
      "div",
      {
        "data-cms-markdown": true,
        "data-loading": true,
        className,
        "aria-busy": true,
      },
      uiText("ui.state.loading"),
    );
  }

  // Error state
  if (error) {
    return createElement(
      "div",
      {
        "data-cms-markdown": true,
        "data-error": true,
        className,
        role: "alert",
      },
      createElement(
        "p",
        { style: { color: "#991b1b" } },
        uiText("ui.markdown.error", undefined, { message: error.message }),
      ),
    );
  }

  // Empty state — content is null or empty string
  if (content === null || content === "") {
    return null;
  }

  // Render with defaults only — no rehype-raw, no custom plugins
  return createElement("div", { "data-cms-markdown": true, className }, createElement(Markdown, { children: content }));
}
