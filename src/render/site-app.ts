/**
 * The React tree of a rendered page, shared by the server render and the browser runtime so hydration
 * matches: `<html lang><head/><body>…</body></html>`. The engine writes the `<head>` tags itself; React 19 skips the
 * extra head tags and the trailing body scripts when it hydrates `document`.
 *
 * The body is the reference site's layout markup (its layout, not-found page and site renderer): the full kind has the chrome styles, the header, `<main>` and the footer; the logo-only
 * kind centres the logo inside `<main>`.
 */
import { createElement, Fragment, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import * as Components from "../react/components/index.js";
import type { CmsComponentProps } from "../core/component-props.js";
import type { CmsApiClient } from "../client/cms-api-client.js";
import type { ResolutionPlan } from "../resolution/index.js";
import type { SurfaceName, TenantConfiguration } from "../schema/tenant-config.js";
import type { PublishedDataDeferred } from "../contracts/render/published-data.js";
import type { ApiHeaderNames } from "../contracts/api-headers.js";
import { CmsProvider } from "../react/cms-provider.js";
import { useStaticBehaviorEnvironment } from "../react/use-static-behavior-environment.js";
import { PlanRenderer, type ComponentMap } from "../react/plan-renderer.js";
import { DeclaredForm, type DeclaredFormProps } from "../react/declared-form.js";
import {
  SITE_CHROME_CSS,
  SITE_CHROME_CURRENT_CSS,
  SITE_CHROME_LAYOUT_CSS,
  SITE_CHROME_SURFACE_CSS,
  SiteFooterBlock,
  SiteHeader,
  type HeaderLayout,
  type NavLink,
} from "./site-chrome.js";

/** One bound data file of a page and the sections it feeds. */
export interface PayloadBinding {
  readonly bindingKey: string;
  readonly path: string;
  readonly kind: "collection" | "document";
  readonly sections: readonly string[];
  readonly deferred?: PublishedDataDeferred;
}

/** What the browser runtime needs to hydrate the page; serialized into `<script type="application/json" id="__cms_data">`. */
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
    /** Header logo size and menu position; absent: the header layout is unchanged. */
    readonly headerLayout?: HeaderLayout;
  };
  /** Set on the not-found page only. */
  readonly notFound?: { readonly title: string; readonly message: string; readonly homeLabel: string };
  /** Set on a route page: the plan with bound data inlined as `__data`, and the tenant with only that page. */
  readonly plan?: ResolutionPlan;
  readonly tenant?: TenantConfiguration;
  readonly dataRevision: number;
  /** `YYYY-MM-DD` in the site's time zone at `builtAt`: the day the inlined `"@today"` snapshot was taken. */
  readonly snapshotDay: string;
  readonly bindings: readonly PayloadBinding[];
  /** The API's header names (`RenderInput.apiHeaders`); absent when not given, and then the page makes no API call. */
  readonly apiHeaders?: ApiHeaderNames;
  /** Path prefix the release is served under; absent at `/`, so the payload bytes stay as before. */
  readonly basePath?: string;
  /** `standard` writes `data-cms-motion` on `<html>`, which the motion CSS keys on; absent otherwise, so the bytes stay as before. */
  readonly motion?: "standard";
}

/** Bound data a refresh replaces, by section id. */
export type SectionData = Readonly<Record<string, unknown>>;

export interface SiteDocumentProps {
  readonly payload: SitePayload;
  /** Browser: the SDK API client for forms. Server: a client that is never called (effects do not run in SSR). */
  readonly api: CmsApiClient;
  /** Browser: called once after mount with a setter that replaces the bound data of sections. */
  readonly onReady?: (update: (data: SectionData) => void) => void;
  /** The Markdown renderer (react-markdown defaults, no raw HTML) of `MarkdownPage` sections; the host supplies it. */
  readonly renderMarkdown?: (markdown: string) => ReactNode;
}

const EMPTY_SERVICES = Object.freeze({}) as never;

function componentMap(
  locale: string,
  api: CmsApiClient,
  basePath: string | undefined,
  apiConfigured: boolean,
  renderMarkdown: ((markdown: string) => ReactNode) | undefined,
): ComponentMap {
  const map: Record<string, ComponentType<CmsComponentProps>> = {};
  for (const [name, value] of Object.entries(Components)) {
    if (typeof value === "function" && /^[A-Z]/.test(name)) map[name] = value as ComponentType<CmsComponentProps>;
  }
  // The SDK markdown renderer (react-markdown defaults, no raw HTML), as `CmsMarkdown`.
  const MarkdownPage = map.MarkdownPage!;
  if (renderMarkdown) {
    map.MarkdownPage = (props: CmsComponentProps) =>
      createElement(MarkdownPage, { ...props, renderMarkdown } as CmsComponentProps);
  }
  map.DeclaredForm = (props: CmsComponentProps) =>
    createElement(DeclaredForm, { locale, ...(props as unknown as Omit<DeclaredFormProps, "api">), api });
  // Card links carry the release base path, so they are right without JavaScript too.
  const RadarSection = map.RadarSection;
  if (RadarSection) {
    map.RadarSection = (props: CmsComponentProps) =>
      createElement(RadarSection, { basePath, ...props } as CmsComponentProps);
  }
  // Pass api and apiConfigured to both contact form components for form submission.
  // apiConfigured is true when thread payload.apiHeaders is present, false otherwise.
  const ContactSection = map.ContactSection;
  if (ContactSection) {
    map.ContactSection = (props: CmsComponentProps) =>
      createElement(ContactSection, { ...props, api, apiConfigured } as CmsComponentProps);
  }
  const ContactSectionConnected = map.ContactSectionConnected;
  if (ContactSectionConnected) {
    map.ContactSectionConnected = (props: CmsComponentProps) =>
      createElement(ContactSectionConnected, { ...props, api, apiConfigured } as CmsComponentProps);
  }
  return map;
}

function withData(plan: ResolutionPlan, data: SectionData): ResolutionPlan {
  if (Object.keys(data).length === 0) return plan;
  return {
    ...plan,
    slots: plan.slots.map((slot) => ({
      ...slot,
      instances: slot.instances.map((instance) =>
        Object.hasOwn(data, instance.sectionId)
          ? { ...instance, props: { ...instance.props, __data: data[instance.sectionId] } }
          : instance,
      ),
    })),
  };
}

function NotFoundSection({
  texts,
  basePath,
}: {
  readonly texts: NonNullable<SitePayload["notFound"]>;
  readonly basePath?: string;
}) {
  return createElement(
    "section",
    { style: { padding: "4rem 1.5rem", textAlign: "center" } },
    createElement("p", { style: { fontSize: "3rem", fontWeight: 700, margin: 0 } }, "404"),
    createElement("h1", { style: { fontSize: "1.5rem" } }, texts.title),
    createElement("p", null, texts.message),
    createElement(
      "a",
      { href: basePath ?? "/", style: { color: "var(--cms-color-accent)", fontWeight: 600 } },
      texts.homeLabel,
    ),
  );
}

function PageContent({
  payload,
  api,
  data,
  renderMarkdown,
}: {
  readonly payload: SitePayload;
  readonly api: CmsApiClient;
  readonly data: SectionData;
  readonly renderMarkdown: ((markdown: string) => ReactNode) | undefined;
}) {
  // apiConfigured is true when payload.apiHeaders is present (from thread), false otherwise.
  const apiConfigured = !!payload.apiHeaders;
  const components = useMemo(
    () => componentMap(payload.locale, api, payload.basePath, apiConfigured, renderMarkdown),
    [payload.locale, payload.basePath, api, apiConfigured, renderMarkdown],
  );
  // The static engine builds its environment from the handler registry, never an empty one.
  const environment = useStaticBehaviorEnvironment();
  if (payload.notFound) return createElement(NotFoundSection, { texts: payload.notFound, basePath: payload.basePath });
  if (!payload.plan || !payload.tenant) return null;
  const children = createElement(PlanRenderer, { plan: withData(payload.plan, data), components });
  return createElement(CmsProvider, {
    tenant: payload.tenant,
    services: EMPTY_SERVICES,
    environment,
    children,
  });
}

/** The body children of a page, as the reference site's layout renders them. */
export function SiteBody({ payload, api, onReady, renderMarkdown }: SiteDocumentProps): ReactNode {
  const [data, setData] = useState<SectionData>({});
  useEffect(() => {
    onReady?.((next) => setData((current) => ({ ...current, ...next })));
  }, [onReady]);
  const content = createElement(PageContent, { payload, api, data, renderMarkdown });
  const { chrome } = payload;
  // The route page's own route (a not-found page has no plan): the same on the server and in the browser.
  const route = payload.plan?.route;
  const currentHref = [...chrome.nav, ...chrome.menuLinks].some((item) => item.href === route) ? route : undefined;
  if (payload.kind === "logo-only") {
    return createElement(
      "main",
      null,
      createElement(
        "div",
        {
          style: {
            minHeight: "100svh",
            display: "grid",
            placeItems: "center",
            padding: "1rem",
            boxSizing: "border-box",
          },
        },
        chrome.logo
          ? createElement("img", {
              src: chrome.logo.url,
              alt: chrome.logo.alt,
              style: { maxWidth: "min(60vw, 480px)", maxHeight: "80svh", width: "auto", height: "auto" },
            })
          : null,
      ),
      content,
    );
  }
  return createElement(
    Fragment,
    null,
    createElement("style", {
      dangerouslySetInnerHTML: {
        __html:
          SITE_CHROME_CSS +
          (chrome.headerSurface ? SITE_CHROME_SURFACE_CSS : "") +
          (chrome.headerLayout ? SITE_CHROME_LAYOUT_CSS : "") +
          (currentHref !== undefined ? SITE_CHROME_CURRENT_CSS : ""),
      },
    }),
    createElement(SiteHeader, {
      surface: chrome.headerSurface,
      layout: chrome.headerLayout,
      currentHref,
      title: chrome.title,
      logo: chrome.logo,
      nav: chrome.nav,
      menuLinks: chrome.menuLinks,
      menuLabel: chrome.menuLabel,
      closeLabel: chrome.closeLabel,
    }),
    createElement("main", null, content),
    chrome.footer ? createElement(SiteFooterBlock, { settings: chrome.footer, surface: chrome.footerSurface }) : null,
  );
}

/** The whole document tree. The server renders it with an empty head that the engine fills; the browser hydrates it. */
export function SiteDocument(props: SiteDocumentProps & { readonly lang: string }): ReactNode {
  return createElement(
    "html",
    { lang: props.lang, ...(props.payload.motion ? { "data-cms-motion": props.payload.motion } : {}) },
    createElement("head", null),
    createElement(
      "body",
      null,
      createElement(SiteBody, {
        payload: props.payload,
        api: props.api,
        onReady: props.onReady,
        renderMarkdown: props.renderMarkdown,
      }),
    ),
  );
}
