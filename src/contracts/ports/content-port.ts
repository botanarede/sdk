/**
 * ContentPort — provider-independent contract for content loading.
 *
 * Handles rendered content (e.g. markdown, HTML, structured content)
 * that components consume via data bindings.
 *
 * Architecture: inward dependencies, SDK-owned data Ports,
 * optional dependency isolation, local testability through Ports.
 */

// ---------------------------------------------------------------------------
// Content Result
// ---------------------------------------------------------------------------

/**
 * The result of loading content.
 * Contains the rendered content string and optional metadata.
 */
export interface ContentResult {
  /** Rendered content (HTML, markdown, or plain text) */
  readonly content: string;
  /** Optional metadata associated with the content */
  readonly metadata?: Readonly<Record<string, unknown>>;
}

// ---------------------------------------------------------------------------
// Content Port Interface
// ---------------------------------------------------------------------------

/**
 * Provider-independent content loading contract.
 *
 * Adapters pass native provider failures across the Port boundary unmodified.
 * The binding service wraps them as BindingResolutionError.
 *
 * Contractual absence (content does not exist) is represented by `null` return.
 */
export interface ContentPort {
  /**
   * Load content by path.
   * @param path - Content path (e.g. "pages/about/intro")
   * @returns The content result or null if it does not exist.
   * @throws Native provider errors (adapter passes them through unmodified).
   */
  loadContent(path: string): Promise<ContentResult | null>;
}
