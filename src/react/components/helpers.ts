/**
 * Shared types and helpers for default CMS components.
 *
 * Architecture: components are props-driven.
 * These helpers detect component states (loading, empty, error, populated)
 * and provide CSS variable references for theme token styling.
 */
import type { CSSProperties, ReactNode } from "react";
import type { CmsComponentProps } from "../../core/component-props.js";
import type { BehaviorDispatchResult, BehaviorPayload } from "../../behaviors/dispatch.js";
import type { FormOutcome } from "../../forms/submit-controller.js";

// Re-export CmsComponentProps for component files
export type { CmsComponentProps } from "../../core/component-props.js";

// ---------------------------------------------------------------------------
// Component State Detection
// ---------------------------------------------------------------------------

/**
 * Detect if the component is in a loading state.
 * Convention: props.__loading === true
 */
export function isLoading(props: CmsComponentProps): boolean {
  return props.__loading === true;
}

/**
 * Detect if the component is in an error state.
 * Convention: props.__error is a truthy string.
 */
export function isError(props: CmsComponentProps): boolean {
  return typeof props.__error === "string" && (props.__error as string).length > 0;
}

/**
 * Get the error message from an error state.
 */
export function getErrorMessage(props: CmsComponentProps): string {
  if (typeof props.__error === "string") return props.__error as string;
  return "An unexpected error occurred";
}

// ---------------------------------------------------------------------------
// CSS Variable Helpers (theme token references)
// ---------------------------------------------------------------------------

/**
 * CSS custom property references for theme colors.
 * Components use these directly in inline styles.
 */
export const css = {
  bg: "var(--cms-color-bg)",
  surface: "var(--cms-color-surface)",
  border: "var(--cms-color-border)",
  text: "var(--cms-color-text)",
  textMuted: "var(--cms-color-text-muted)",
  accent: "var(--cms-color-accent)",
  accentHover: "var(--cms-color-accent-hover)",
  accentContrast: "var(--cms-color-accent-contrast)",
  accent2: "var(--cms-color-accent-2)",
  accent2Hover: "var(--cms-color-accent-2-hover)",
  accent2Contrast: "var(--cms-color-accent-2-contrast)",
} as const;

// ---------------------------------------------------------------------------
// Common Inline Style Patterns
// ---------------------------------------------------------------------------

/** Base section wrapper styles */
export const sectionStyle: CSSProperties = {
  padding: "2rem 1rem",
  color: css.text,
  // The body font token when the theme sets one, else the same system stack as before.
  fontFamily:
    'var(--cms-font-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif)',
};

/** Heading styles */
export const headingStyle: CSSProperties = {
  fontSize: "1.5rem",
  fontWeight: 700,
  marginBottom: "1.5rem",
  color: css.text,
};

// shortcut: selects by the serialized inline style, replace with the part hooks once they exist.
export { HEADING_STYLE_SELECTOR } from "../../schema/theme-style-selectors.js";

/** Loading indicator styles */
export const loadingStyle: CSSProperties = {
  padding: "2rem",
  textAlign: "center" as const,
  color: css.textMuted,
};

/** Error state styles */
export const errorStyle: CSSProperties = {
  padding: "1rem",
  border: `1px solid ${css.border}`,
  borderRadius: "0.375rem",
  backgroundColor: css.surface,
  color: css.textMuted,
};

/** Empty state styles */
export const emptyStyle: CSSProperties = {
  padding: "2rem",
  textAlign: "center" as const,
  color: css.textMuted,
};

/** Grid container styles with responsive auto-fill */
export function gridStyle(minWidth = "280px", gap = "1.5rem"): CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${minWidth}), 1fr))`,
    gap,
  };
}

/** Card styles */
export const cardStyle: CSSProperties = {
  border: `1px solid ${css.border}`,
  borderRadius: "0.5rem",
  overflow: "hidden",
  backgroundColor: css.surface,
};

/** Button base styles */
export const buttonStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "0.5rem 1rem",
  borderRadius: "0.375rem",
  border: "none",
  backgroundColor: css.accent,
  color: css.accentContrast,
  fontWeight: 500,
  cursor: "pointer",
};

/** Attributes of an anchor to `href`: an external `http(s)` target opens in a new tab without an opener. */
export function externalLinkProps(href: string): { target?: string; rel?: string } {
  return /^https?:\/\//.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {};
}

/** Link styles */
export const linkStyle: CSSProperties = {
  color: css.accent,
  textDecoration: "none",
};

// shortcut: selects by the serialized inline style, replace with the part hooks once they exist.
export { LINK_STYLE_SELECTOR } from "../../schema/theme-style-selectors.js";

// ---------------------------------------------------------------------------
// Behaviour Dispatch
// ---------------------------------------------------------------------------

/**
 * Dispatch a behaviour and never drop the result: a failed dispatch logs one
 * `console.warn` naming the section, the kind and the code, so a behaviour that
 * did not happen is visible instead of silent. Returns the result for callers
 * that fall back (a real link navigates itself when dispatch fails).
 */
export async function dispatchWithWarning(
  sectionId: string,
  dispatch: CmsComponentProps["dispatch"],
  payload: BehaviorPayload,
): Promise<BehaviorDispatchResult> {
  const result = await dispatch(payload);
  if (!result.ok) {
    console.warn(
      `[botanarede] behavior dispatch failed section=${sectionId} kind=${result.error.kind} code=${result.error.code}`,
    );
  }
  return result;
}

// ---------------------------------------------------------------------------
// Contact form
//
// How a contact section draws its declared form. The host renders it (the render
// engine passes `DeclaredForm` from `/react` with its API client); the contact
// sections hold no field list and no transport.
// ---------------------------------------------------------------------------

export interface ContactFormRequest {
  /** Declaration name in the tenant schema (the section's `form` prop). */
  readonly name: string;
  /** Prefix of the field ids, unique on the page. */
  readonly idPrefix: string;
  readonly submitLabel: string;
  readonly submittingLabel: string;
  readonly successMessage: string;
  /** When set, replaces the API's failure message and the default. */
  readonly failureMessage?: string;
  /** Called after each submit, for the section's toast. */
  readonly onOutcome: (outcome: FormOutcome) => void;
}

export type ContactFormRenderer = (request: ContactFormRequest) => ReactNode;

/** The declared form a section draws when its `form` prop is unset. */
export function contactFormName(form: unknown): string {
  return typeof form === "string" && form ? form : "contact";
}

/** The toast text and severity of an outcome. */
export function contactToast({ kind, message }: FormOutcome) {
  if (kind === "sent") return { message, severity: "success" as const };
  if (kind === "failed") return { message, severity: "error" as const };
  return { message: `Please fix: ${message}`, severity: "warning" as const };
}
