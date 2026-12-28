/**
 * The site's replacements of the built-in strings for the render in progress. Engine-only: not exported from
 * `@botanarede/sdk/text`, because every subpath bundle holds its own copy of the value.
 */

/** Replacement strings by catalogue key (no import of the catalogue, which reads this module). */
type Overrides = Readonly<Partial<Record<string, string>>>;

let active: Overrides | undefined;

export const activeTextOverrides = (): Overrides | undefined => active;

/**
 * Sets the replacements that `uiText` applies when a call gives none, and returns the previous ones. The render engine
 * sets it around a synchronous server render and in the browser runtime, where a page has one locale.
 */
export function setUiTextOverrides(overrides: Overrides | undefined): Overrides | undefined {
  const previous = active;
  active = overrides;
  return previous;
}
