/**
 * The types of the payload a rendered page carries for its browser runtime, serialized into
 * `<script type="application/json" id="__cms_data">`. Types only, so `/render` stays framework-neutral.
 */
import type { ResolutionPlan } from "../resolution/index.js";
import type { SurfaceName, TenantConfiguration } from "../schema/tenant-config.js";
import type { PublishedDataDeferred } from "../contracts/render/published-data.js";
import type { ApiHeaderNames } from "../contracts/api-headers.js";
import type { AttestationConfig } from "../attestation/index.js";

export interface NavLink {
  readonly label: string;
  readonly href: string;
}

/** The header's closed layout choices (`site.theme.header`); each set key becomes a `data-*` attribute. */
export interface HeaderLayout {
  readonly logoSize?: "sm" | "md" | "lg";
  readonly nav?: "end" | "center";
  readonly navAlign?: "center" | "bottom";
  readonly menuButton?: "text" | "icon";
}

/** One locale of the page: `href` is the same page in that locale. */
export interface LanguageLink {
  readonly code: string;
  readonly label?: string;
  readonly href: string;
  readonly current?: true;
}

/** One bound data file of a page and the sections it feeds. */
export interface PayloadBinding {
  readonly bindingKey: string;
  readonly path: string;
  readonly kind: "collection" | "document";
  readonly sections: readonly string[];
  readonly deferred?: PublishedDataDeferred;
}

/** What the browser runtime needs to hydrate the page. */
export interface SitePayload {
  readonly v: 1;
  readonly kind: "full" | "logo-only";
  readonly locale: string;
  readonly timeZone: string;
  readonly chrome: {
    readonly title: string;
    readonly logo?: { readonly url: string; readonly alt: string };
    readonly nav: readonly NavLink[];
    readonly menuLinks: readonly NavLink[];
    readonly menuLabel: string;
    readonly closeLabel: string;
    readonly footer?: Record<string, unknown>;
    /** Theme surface of the header (and its menu sheet) and of the footer; absent: the chrome is unchanged. */
    readonly headerSurface?: SurfaceName;
    readonly footerSurface?: SurfaceName;
    /** Header logo size, menu position and menu button; absent: the header layout is unchanged. */
    readonly headerLayout?: HeaderLayout;
    /** Footer layout; absent: today's column flow. */
    readonly footerLayout?: "columns" | "three";
    /** The language switcher's links (the first is the default locale); absent with one locale. */
    readonly languages?: readonly LanguageLink[];
    /** Replacements of the built-in `ui.*` strings in the page's locale; absent when there are none. */
    readonly uiText?: Readonly<Record<string, string>>;
  };
  /** Text direction of `<html>`; absent when the locale list sets none. */
  readonly dir?: "ltr" | "rtl";
  /** Set on the not-found page only. */
  readonly notFound?: { readonly title: string; readonly message: string; readonly homeLabel: string };
  /** Set on a route page: the plan with bound data inlined as `__data`, and the tenant with only that page. */
  readonly plan?: ResolutionPlan;
  readonly tenant?: TenantConfiguration;
  readonly dataRevision: number;
  /** Revision of the text release the page was rendered with; absent at 0, so the bytes stay as before. */
  readonly textRevision?: number;
  /** `YYYY-MM-DD` in the site's time zone at `builtAt`: the day the inlined `"@today"` snapshot was taken. */
  readonly snapshotDay: string;
  readonly bindings: readonly PayloadBinding[];
  /** The API's header names (`RenderInput.apiHeaders`); absent when not given, and then the page makes no API call. */
  readonly apiHeaders?: ApiHeaderNames;
  /** The attestation provider's public configuration (`RenderInput.attestation`); absent: the development adapter. */
  readonly attestation?: AttestationConfig;
  /** Path prefix the release is served under; absent at `/`, so the payload bytes stay as before. */
  readonly basePath?: string;
  /** `standard` writes `data-cms-motion` on `<html>`, which the motion CSS keys on; absent otherwise, so the bytes stay as before. */
  readonly motion?: "standard";
}

/** Bound data a refresh replaces, by section id. */
export type SectionData = Readonly<Record<string, unknown>>;
