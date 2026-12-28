/**
 * Selector hooks of the shared inline styles in `react/components/helpers.ts`.
 *
 * shortcut: selects by the serialized inline style, replace with the part hooks once they exist
 *
 * The constants live in the framework-neutral root schema because the pure theme CSS and the React components must
 * use the same bytes; `helpers.ts` re-exports them next to the style objects they mirror, and a render test fails when
 * an inline style changes without its hook.
 */
export const HEADING_STYLE_SELECTOR =
  '[style*="font-size:1.5rem;font-weight:700;margin-bottom:1.5rem;color:var(--cms-color-text)"]';

/**
 * Matches text-link anchors only: the shared link style serializes its accent colour and decoration as one pair.
 * Button-styled anchors use the accent-contrast colour and other declarations, so they never match.
 */
export const LINK_STYLE_SELECTOR = 'a[style*="color:var(--cms-color-accent);text-decoration:none"]';
