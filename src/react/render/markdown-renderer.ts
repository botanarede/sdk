/**
 * The Markdown renderer of the server engine. `react-markdown` is an optional peer: it is loaded once, when this module
 * is first imported, and only a missing package is tolerated. A page with no Markdown section renders without it; a page
 * with one fails with a clear message instead of a bare module-resolution error at import time.
 *
 * shortcut: the load uses a top-level `await`, so this module (and `/react/render`) is ESM-only and needs a host that supports it
 * (Node >= 22.12 here). Upgrade to an async `renderRelease` if a synchronous host needs the engine without the peer.
 */
import { createElement, type ReactNode } from "react";

export type MarkdownRenderer = (markdown: string) => ReactNode;

async function load(): Promise<MarkdownRenderer | undefined> {
  try {
    const { default: Markdown } = await import("react-markdown");
    return (markdown) => createElement(Markdown, { children: markdown });
  } catch (error) {
    if ((error as { code?: unknown }).code === "ERR_MODULE_NOT_FOUND" && String(error).includes("react-markdown")) {
      return undefined;
    }
    throw error;
  }
}

const loaded = await load();

/** Renders Markdown with `react-markdown` defaults (no raw HTML); throws when the peer is not installed. */
export const renderMarkdownServer: MarkdownRenderer =
  loaded ??
  (() => {
    throw new Error(
      'A page has a Markdown section, which needs the optional peer "react-markdown" (>=10). Install it.',
    );
  });
