/**
 * Problems a render reports instead of a release. Append-only `snake_case` codes: a code is
 * never renamed or removed. `path` points into the input document; `message` never carries a data value.
 */
export const RENDER_PROBLEM_CODES = [
  "invalid_document",
  "tenant_mismatch",
  "unsafe_route",
  "reserved_route",
  "duplicate_route",
  "missing_root",
  "missing_base_url",
  "invalid_redirect",
  "logo_only_violation",
  "binding_not_public",
  "binding_unsupported",
  "binding_data_missing",
  "invalid_binding_data",
  "missing_engine_asset",
  "unknown_route",
  "engine_react_mismatch",
  "invalid_csp_origin",
  "invalid_tag_loader",
  "invalid_api_headers",
  "asset_invalid",
  "theme_asset_missing",
  "theme_surface_undefined",
  "theme_font_undefined",
  "invalid_base_path",
  "dangling_url",
  "invalid_attestation",
] as const;

export type RenderProblemCode = (typeof RENDER_PROBLEM_CODES)[number];

export interface RenderProblem {
  readonly code: RenderProblemCode;
  readonly message: string;
  readonly path?: string;
}

/** A text a locale's translation does not give; the page shows the default locale's text. A report, not a problem. */
export interface MissingText {
  readonly locale: string;
  readonly key: string;
}
