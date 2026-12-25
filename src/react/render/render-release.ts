/**
 * The SDK render engine: a validated published revision plus the binding
 * data the API read becomes a complete static release. Pure and deterministic: no port, no `fetch`, no `node:`
 * module, no environment, no clock (the caller passes `builtAt`). The same input gives the same bytes for every file.
 */
import { createElement } from "react";
import { renderToString, version as serverReactDomVersion } from "react-dom/server";
import { resolve, type ResolvedInstance } from "../../resolution/index.js";
import {
  ASSET_PATH_PATTERN,
  GENERIC_FONT_FAMILIES,
  SURFACE_COLOR_KEYS,
  SiteDocumentSchema,
  type SiteDocument,
  type SiteSettings,
} from "../../schema/site-document.js";
import { SURFACE_NAMES, type DataBinding, type Page, type SurfaceName } from "../../schema/tenant-config.js";
import { colorTokens, lightColors } from "../../theme/tokens.js";
import { motionCss, pageTransitionCss, revealCss, type MotionPreset, type RevealValue } from "../../motion/index.js";
import type { ApiHeaderNames } from "../../contracts/api-headers.js";
import {
  RELEASE_MANIFEST_PATH,
  type ReleaseCacheClass,
  type ReleaseDataEntry,
  type ReleaseFile,
  type ReleaseManifest,
} from "../../contracts/render/release-manifest.js";
import { publishedDataPath, type PublishedData } from "../../contracts/render/published-data.js";
import type { RenderProblem } from "../../contracts/render/render-problem.js";
import { applyDeferred, planBinding, todayIn, type BindingPlan } from "../../render/binding.js";
import { checkExportConfig, logoOnlyProblems, redirectsOf } from "../../render/export-checks.js";
import { cspHash, sha256Hex, utf8 } from "../../render/hash.js";
import type { PayloadBinding, SitePayload } from "../../render/site-payload.js";
import {
  jsonLdBlocks,
  notFoundHeadTags,
  originOf,
  pageHeadTags,
  robotsTxt,
  serializeJsonLd,
  sitemapXml,
  tagBootstrap,
} from "./seo.js";
import { INERT_API } from "../../render/inert-api.js";
import {
  danglingEngineUrls,
  normalizeBasePath,
  prefixHtmlUrls,
  prefixPayloadUrls,
  prefixUrl,
} from "../../render/base-path.js";
import { renderMarkdownServer } from "./markdown-renderer.js";
import { SiteDocument as SiteDocumentTree } from "./site-app.js";

/** A static file the engine ships (the runtime bundle, the site icon), loaded by the caller from the package. */
export interface EngineFile {
  readonly path: string;
  readonly content: Uint8Array;
  readonly type: string;
}

export interface EngineAssets {
  /** SDK version (and build) that produced the runtime bundle; part of the release id. */
  readonly version: string;
  readonly files: readonly EngineFile[];
  /**
   * The React DOM version the runtime bundle inlined (`engine-assets.json`). When
   * set, a server render on another React DOM version is refused (`engine_react_mismatch`), because hydration needs
   * the same pair on both sides. The package's `./render/engine` build inlines that same pair.
   */
  readonly react?: string;
}

export interface RenderData {
  /** Monotonic per tenant, stamped by the API. */
  readonly dataRevision: number;
  /** Tables the API's `tableAccess` found public for this tenant. The engine cannot read that policy itself. */
  readonly publicTables: readonly string[];
  /** Public DTOs of each binding's superset query, by `bindingKey` (see `planBinding`). */
  readonly bindings: Readonly<Record<string, readonly Record<string, unknown>[]>>;
}

/**
 * Third-party origins the security header set allows, per directive, in the given order. The caller (the platform)
 * supplies them; the engine names no provider origin. Each entry is an `https:` origin or path prefix, optionally with
 * one leading `*.` host label. An output check only, not a security control: the platform decides the list.
 */
export interface CspOrigins {
  /** Listed in `script-src` after `'self'` and the inline-script hashes. */
  readonly script?: readonly string[];
  /** Listed in `connect-src` after `'self'`. */
  readonly connect?: readonly string[];
  /** The whole `frame-src` list; `frame-src 'none'` when empty. */
  readonly frame?: readonly string[];
}

export interface RenderInput {
  /** The raw site document (`{ site, tenant }`) of the published revision; validated here. */
  readonly document: unknown;
  readonly identity: {
    readonly tenantId: string;
    readonly revision: number;
    readonly configRevision: string;
    readonly kind: "full" | "logo-only";
  };
  /** ISO time of the release: the only clock the engine sees (`"@today"` of the inlined snapshot, `generatedAt`). */
  readonly builtAt: string;
  readonly data: RenderData;
  readonly engine: EngineAssets;
  /**
   * Load the tag manager container script from {@link RenderInput.tagLoader} (default off: previews and tests send no
   * tracking traffic).
   */
  readonly tracking?: boolean;
  /**
   * The `https:` URL of the tag manager container script, to which the engine appends the URL-encoded container id
   * (for example a URL ending in `?id=`). The caller (the platform) supplies it; without it no loader is rendered.
   */
  readonly tagLoader?: string;
  /**
   * A local site with no platform behind it (the CLI's `build`): the manifest gets no `/api/` proxy and
   * no `proxy` requirement. Default off, so the platform render keeps its exact bytes.
   */
  readonly standalone?: boolean;
  /** Third-party CSP origins (see {@link CspOrigins}). Without it the security header set lists no third-party origin. */
  readonly cspOrigins?: CspOrigins;
  /**
   * Header names of the API behind `/api/`, supplied by the caller (the platform) and written into every page
   * payload. Omitted: the payload has no `apiHeaders` key and the page's forms make no API call. Each name must be a
   * lowercase header token and the two must differ: an output check only, not a security control.
   */
  readonly apiHeaders?: ApiHeaderNames;
  /**
   * Files the site theme refers to (WOFF2 fonts, background images), supplied by the caller (the platform) at
   * content-addressed paths `/_cms/assets/<sha256>.<ext>` with `ext` one of `woff2`, `png`, `jpg`, `webp`. They become
   * release files with the `immutable` cache rule. The engine checks each path pattern, the SHA-256 of the content
   * against the name and the type against the extension: checks that keep a release consistent, not a security
   * control. Where the bytes come from, and who may supply them, is the platform's concern.
   */
  readonly assets?: readonly EngineFile[];
  /**
   * Path prefix the release is served under (for example `/<repo>/` on a project site). Normalised to start and
   * end with `/`; a scheme, `//`, `..`, a query or a fragment is a render problem. Default `/`, and then every
   * byte is as before. With a prefix, every same-origin URL the engine emits carries it exactly once and the
   * payload names it once, so the server and the browser read the same value.
   */
  readonly basePath?: string;
}

export type RenderReleaseResult =
  | { readonly ok: true; readonly files: readonly ReleaseFile[]; readonly manifest: ReleaseManifest }
  | { readonly ok: false; readonly problems: readonly RenderProblem[] };

export type RenderPageResult =
  { readonly ok: true; readonly html: string } | { readonly ok: false; readonly problems: readonly RenderProblem[] };

export const RUNTIME_PATH_PATTERN = /^\/_cms\/static\/runtime\.([a-f0-9]{16})\.js$/;
const ENGINE_FILE_PATH = /^\/(?:_cms\/static\/[A-Za-z0-9._-]+|icon\.svg)$/;
const SHA256_HEX = /^[a-f0-9]{64}$/;
/** An `https:` origin or path prefix: lowercase host (one optional leading `*.` label), optional port and path. */
const CSP_ORIGIN =
  /^https:\/\/(?:\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d{1,5})?(?:\/[A-Za-z0-9._~/-]*)?$/;
const CSP_DIRECTIVES = ["script", "connect", "frame"] as const;
/** A lowercase HTTP header token. */
const HEADER_NAME = /^[a-z0-9-]+$/;
const API_HEADER_KEYS = ["attestation", "tenantHost"] as const;
/** An `https:` URL with a lowercase host, optional port, path and plain query (no quote, space or `<`). */
const TAG_LOADER =
  /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d{1,5})?(?:\/[A-Za-z0-9._~/-]*)?(?:\?[A-Za-z0-9._~=&-]*)?$/;
const HTML = "text/html; charset=utf-8";

interface BoundSection {
  readonly sectionId: string;
  readonly plan: BindingPlan;
}

interface Prepared {
  readonly input: RenderInput;
  /** The validated base path (`/` when unset): the one value every emitted URL and the payload share. */
  readonly basePath: string;
  readonly document: SiteDocument;
  readonly origin: string;
  readonly runtimePath: string;
  readonly bindingsByPage: ReadonlyMap<string, readonly BoundSection[]>;
  /** Surface names some rendered section uses, in the closed enum's order. */
  readonly surfaces: readonly SurfaceName[];
  /** Reveal values some rendered section uses; always empty unless the theme's motion is `standard`. */
  readonly reveals: readonly RevealValue[];
}

const ASSET_TYPES: Readonly<Record<string, string>> = {
  woff2: "font/woff2",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

function problem(code: RenderProblem["code"], message: string, path?: string): RenderProblem {
  return path === undefined ? { code, message } : { code, message, path };
}

function isRecordArray(value: unknown): value is Record<string, unknown>[] {
  return (
    Array.isArray(value) && value.every((item) => item !== null && typeof item === "object" && !Array.isArray(item))
  );
}

/** Shape and syntax of the CSP origin lists; the messages name the directive and index, never the value. */
function cspOriginProblems(origins: unknown): string[] {
  if (origins === undefined) return [];
  if (origins === null || typeof origins !== "object" || Array.isArray(origins))
    return ["cspOrigins must be an object"];
  const messages: string[] = [];
  for (const key of Object.keys(origins))
    if (!(CSP_DIRECTIVES as readonly string[]).includes(key)) messages.push(`cspOrigins.${key} is not a directive`);
  for (const directive of CSP_DIRECTIVES) {
    const list = (origins as Record<string, unknown>)[directive];
    if (list === undefined) continue;
    if (!Array.isArray(list)) {
      messages.push(`cspOrigins.${directive} must be a list`);
      continue;
    }
    list.forEach((entry: unknown, index) => {
      if (typeof entry !== "string" || !CSP_ORIGIN.test(entry))
        messages.push(`cspOrigins.${directive}[${index}] is not an https origin or prefix`);
    });
  }
  return messages;
}

/** Shape and syntax of the API header names; the messages name the key, never the value. */
function apiHeaderProblems(names: unknown): string[] {
  if (names === undefined) return [];
  if (names === null || typeof names !== "object" || Array.isArray(names)) return ["apiHeaders must be an object"];
  const messages: string[] = [];
  for (const key of Object.keys(names))
    if (!(API_HEADER_KEYS as readonly string[]).includes(key)) messages.push(`apiHeaders.${key} is not a header`);
  for (const key of API_HEADER_KEYS) {
    const name = (names as Record<string, unknown>)[key];
    if (typeof name !== "string" || !HEADER_NAME.test(name))
      messages.push(`apiHeaders.${key} is not a lowercase header name`);
  }
  const { attestation, tenantHost } = names as Record<string, unknown>;
  if (messages.length === 0 && attestation === tenantHost) messages.push("apiHeaders names must differ");
  return messages;
}

/** Path pattern, content hash and type of each supplied asset; the messages name the index, never a value. */
function assetProblems(assets: unknown): RenderProblem[] {
  if (assets === undefined) return [];
  if (!Array.isArray(assets)) return [problem("asset_invalid", "assets must be a list")];
  const found: RenderProblem[] = [];
  const seen = new Set<string>();
  assets.forEach((asset: Partial<EngineFile> | null, index) => {
    const at = `assets.${index}`;
    const match = typeof asset?.path === "string" ? ASSET_PATH_PATTERN.exec(asset.path) : null;
    if (!match || !(asset?.content instanceof Uint8Array)) {
      found.push(problem("asset_invalid", "The asset is not bytes at a content-addressed asset path", at));
      return;
    }
    if (sha256Hex(asset.content) !== match[1])
      found.push(problem("asset_invalid", "The asset content does not match the hash in its path", at));
    if (asset.type !== ASSET_TYPES[match[2]!])
      found.push(problem("asset_invalid", "The asset type does not match its extension", at));
    if (seen.has(asset.path!)) found.push(problem("asset_invalid", "The asset path is listed twice", at));
    seen.add(asset.path!);
  });
  return found;
}

/** The theme's references to assets, font families and surfaces must all resolve: a miss is a problem, never a fallback. */
function themeProblems(
  site: SiteSettings,
  assetPaths: ReadonlySet<string>,
  pageIds: ReadonlySet<string>,
): RenderProblem[] {
  const theme = site.theme;
  if (!theme) return [];
  const found: RenderProblem[] = [];
  const missing = (path: string) =>
    found.push(problem("theme_asset_missing", "The theme refers to an asset that was not supplied", path));
  theme.fontFaces?.forEach((face, index) => {
    if (!assetPaths.has(face.src)) missing(`site.theme.fontFaces.${index}.src`);
  });
  if (theme.background?.image.startsWith("/") && !assetPaths.has(theme.background.image))
    missing("site.theme.background.image");
  for (const [pageId, background] of Object.entries(theme.pageBackgrounds ?? {})) {
    if (!pageIds.has(pageId))
      found.push(
        problem(
          "invalid_document",
          "The theme sets a page background for an id that is not a page of the document",
          `site.theme.pageBackgrounds.${pageId}`,
        ),
      );
    else if (background.image.startsWith("/") && !assetPaths.has(background.image))
      missing(`site.theme.pageBackgrounds.${pageId}.image`);
  }
  const known = new Set<string>([...GENERIC_FONT_FAMILIES, ...(theme.fontFaces ?? []).map((face) => face.family)]);
  for (const role of ["heading", "body"] as const)
    theme.fonts?.[role]?.forEach((name, index) => {
      if (!known.has(name))
        found.push(
          problem(
            "theme_font_undefined",
            "The font stack names a family with no font face and no generic family",
            `site.theme.fonts.${role}.${index}`,
          ),
        );
    });
  return found;
}

/** Every check of a release, before any byte is produced; an empty problem list means the release can be rendered. */
function prepare(input: RenderInput): { ok: true; prepared: Prepared } | { ok: false; problems: RenderProblem[] } {
  const problems: RenderProblem[] = [];
  const { identity } = input;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(identity.tenantId))
    problems.push(problem("invalid_document", "identity.tenantId is not a tenant id"));
  if (!Number.isInteger(identity.revision) || identity.revision < 0)
    problems.push(problem("invalid_document", "identity.revision must be a non-negative integer"));
  if (!SHA256_HEX.test(identity.configRevision))
    problems.push(problem("invalid_document", "identity.configRevision must be 64 hex"));
  if (identity.kind !== "full" && identity.kind !== "logo-only")
    problems.push(problem("invalid_document", "identity.kind must be full or logo-only"));
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(input.builtAt) ||
    Number.isNaN(Date.parse(input.builtAt))
  ) {
    problems.push(problem("invalid_document", "builtAt must be an ISO UTC time"));
  }
  if (!Number.isInteger(input.data.dataRevision) || input.data.dataRevision < 0)
    problems.push(problem("invalid_binding_data", "dataRevision must be a non-negative integer"));

  for (const found of checkExportConfig(input.document, identity.tenantId))
    problems.push(problem(found.kind, found.message));
  if (identity.kind === "logo-only")
    for (const message of logoOnlyProblems(input.document)) problems.push(problem("logo_only_violation", message));

  const runtimes = input.engine.files.filter((file) => RUNTIME_PATH_PATTERN.test(file.path));
  if (runtimes.length !== 1)
    problems.push(problem("missing_engine_asset", "The engine assets must hold exactly one runtime bundle"));
  for (const file of input.engine.files) {
    if (!ENGINE_FILE_PATH.test(file.path))
      problems.push(problem("missing_engine_asset", `Engine file path is not allowed: ${file.path}`));
    const hashed = RUNTIME_PATH_PATTERN.exec(file.path);
    if (hashed && sha256Hex(file.content).slice(0, 16) !== hashed[1])
      problems.push(problem("missing_engine_asset", "The runtime bundle does not match its content hash"));
  }
  if (!input.engine.version) problems.push(problem("missing_engine_asset", "engine.version is empty"));
  if (input.engine.react !== undefined && input.engine.react !== serverReactDomVersion) {
    problems.push(
      problem(
        "engine_react_mismatch",
        `The runtime bundle inlined React DOM ${input.engine.react}; the server renders with ${serverReactDomVersion}`,
      ),
    );
  }

  for (const message of cspOriginProblems(input.cspOrigins)) problems.push(problem("invalid_csp_origin", message));
  if (input.tagLoader !== undefined && (typeof input.tagLoader !== "string" || !TAG_LOADER.test(input.tagLoader)))
    problems.push(problem("invalid_tag_loader", "tagLoader is not an https URL"));
  for (const message of apiHeaderProblems(input.apiHeaders)) problems.push(problem("invalid_api_headers", message));
  const basePath = normalizeBasePath(input.basePath);
  if (!basePath.ok) problems.push(problem("invalid_base_path", basePath.message));
  problems.push(...assetProblems(input.assets));

  const parsed = SiteDocumentSchema.safeParse(input.document);
  if (!parsed.success) {
    for (const issue of parsed.error.issues)
      problems.push(problem("invalid_document", issue.message, issue.path.join(".")));
    return { ok: false, problems };
  }
  const document = parsed.data;
  problems.push(
    ...themeProblems(
      document.site,
      // A malformed entry is already an `asset_invalid` problem; it only has no path to match here.
      new Set(
        Array.isArray(input.assets)
          ? input.assets.flatMap((asset: Partial<EngineFile> | null) =>
              typeof asset?.path === "string" ? [asset.path] : [],
            )
          : [],
      ),
      new Set(document.tenant.pages.map((page) => page.id)),
    ),
  );

  const publicTables = new Set(input.data.publicTables);
  const bindingsByPage = new Map<string, BoundSection[]>();
  const usedSurfaces = new Set<SurfaceName>();
  const usedReveals = new Set<RevealValue>();
  // The chrome (header, footer) uses a surface like a section does: the scoped rule is emitted and it must be defined.
  for (const part of ["header", "footer"] as const) {
    const surface = document.site.theme?.[part]?.surface;
    if (!surface) continue;
    usedSurfaces.add(surface);
    if (!document.site.theme?.surfaces?.[surface])
      problems.push(
        problem(
          "theme_surface_undefined",
          `The ${part} names a surface the theme does not define`,
          `site.theme.${part}.surface`,
        ),
      );
  }
  for (const page of document.tenant.pages) {
    const bound: BoundSection[] = [];
    for (const slot of resolve(document.tenant, page.route).slots) {
      for (const instance of slot.instances) {
        if (instance.reveal && document.site.theme?.motion === "standard") usedReveals.add(instance.reveal);
        if (instance.surface) {
          usedSurfaces.add(instance.surface);
          if (!document.site.theme?.surfaces?.[instance.surface])
            problems.push(
              problem(
                "theme_surface_undefined",
                "The section names a surface the theme does not define",
                `${page.route} ${instance.sectionId}`,
              ),
            );
        }
        if (!instance.binding) continue;
        const path = `${page.route} ${instance.sectionId}`;
        const binding = instance.binding as DataBinding;
        const planned = planBinding(binding);
        if (!planned.ok) {
          problems.push(problem("binding_unsupported", planned.message, path));
          continue;
        }
        // Only public bindings are written: `publicRead` on a table the API's policy says is public.
        if (binding.publicRead === false || !publicTables.has(planned.plan.table)) {
          problems.push(problem("binding_not_public", "The binding is not a public read of a public table", path));
          continue;
        }
        const items = input.data.bindings[planned.plan.bindingKey];
        if (items === undefined)
          problems.push(problem("binding_data_missing", "No data was given for the binding", path));
        else if (!isRecordArray(items) || (planned.plan.kind === "document" && items.length > 1)) {
          problems.push(
            problem(
              "invalid_binding_data",
              "The binding data must be a list of objects (at most one for a document)",
              path,
            ),
          );
        }
        bound.push({ sectionId: instance.sectionId, plan: planned.plan });
      }
    }
    bindingsByPage.set(page.route, bound);
  }
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    prepared: {
      input,
      basePath: basePath.ok ? basePath.basePath : "/",
      document,
      origin: originOf(document),
      runtimePath: runtimes[0]!.path,
      bindingsByPage,
      surfaces: SURFACE_NAMES.filter((name) => usedSurfaces.has(name)),
      reveals: [...usedReveals],
    },
  };
}

const cssName = (token: string): string => token.replace(/^var\((.*)\)$/, "$1");
const stripCss = (value: string): string => value.replace(/[;{}<>]/g, "");
/** The hero title sizes the theme names (`md` is the component's own default). */
const HERO_TITLE_SIZES = { md: "2.5rem", lg: "3.25rem", xl: "4rem" } as const;
/** The contained hero's corner radii (`sm` is the default). */
const HERO_RADII = { none: "0", sm: "0.5rem", md: "1rem" } as const;
/** The contained hero's width in px when the theme sets none. */
const HERO_DEFAULT_WIDTH = 1200;
/** Light arrows: a light-grey circle and a dark chevron (contrast above 3:1); `dark` is the component default. */
const HERO_LIGHT_ARROWS = ["--cms-hero-arrow-bg:#e5e7eb", "--cms-hero-arrow-color:#111827"];
/** The hero carousel's root; its previous and next buttons are its direct `button` children (the dots sit in a list). */
const HERO_SELECTOR = '[aria-roledescription="carousel"]';
const GENERIC_FAMILIES: ReadonlySet<string> = new Set(GENERIC_FONT_FAMILIES);

/** A font stack as a CSS value: quoted family names, a generic family last (`sans-serif` is appended when missing). */
function fontStack(stack: readonly string[]): string {
  const names = stack.map((name) => (GENERIC_FAMILIES.has(name) ? name : `"${name}"`));
  return (GENERIC_FAMILIES.has(stack[stack.length - 1]!) ? names : [...names, "sans-serif"]).join(", ");
}

/**
 * The page's `<style>`: the colour tokens as CSS variables, then, only for the theme fields the site sets, the
 * `@font-face` rules, font, second-accent and background tokens and one scoped rule per used surface. A site without
 * those fields gets the same text as before they existed. With `pageId`, a `theme.pageBackgrounds` entry for that
 * page replaces the site background in the page's `body` rule.
 */
function themeCss(
  site: SiteSettings,
  surfaces: readonly SurfaceName[],
  reveals: readonly RevealValue[],
  pageId?: string,
  basePath = "/",
): string {
  const { colors, theme } = site;
  const declarations = (Object.keys(lightColors) as (keyof typeof lightColors)[]).map((key) => {
    const value = colors[key] ?? lightColors[key];
    return `${cssName(colorTokens[key])}:${stripCss(value)}`;
  });
  if (colors.accent2 !== undefined) {
    declarations.push(
      `${cssName(colorTokens.accent2)}:${stripCss(colors.accent2)}`,
      `${cssName(colorTokens.accent2Hover)}:${stripCss(colors.accent2Hover ?? colors.accent2)}`,
      `${cssName(colorTokens.accent2Contrast)}:${stripCss(colors.accent2Contrast ?? colors.accentContrast ?? lightColors.accentContrast)}`,
    );
  }
  if (colors.navActive !== undefined)
    declarations.push(`${cssName(colorTokens.navActive)}:${stripCss(colors.navActive)}`);
  const hero = theme?.hero;
  if (hero?.titleColor !== undefined) declarations.push(`--cms-hero-title-color:${stripCss(hero.titleColor)}`);
  if (hero?.titleSize !== undefined) declarations.push(`--cms-hero-title-size:${HERO_TITLE_SIZES[hero.titleSize]}`);
  if (hero?.arrows === "light") declarations.push(...HERO_LIGHT_ARROWS);
  if (hero?.layout === "contained") {
    declarations.push(`--cms-hero-width:${hero.width ?? HERO_DEFAULT_WIDTH}px`);
    declarations.push(`--cms-hero-radius:${HERO_RADII[hero.radius ?? "sm"]}`);
  }
  const contentWidth = theme?.layout?.contentWidth;
  if (contentWidth !== undefined) declarations.push(`--cms-content-width:${contentWidth}px`);
  if (theme?.fonts?.heading) declarations.push(`--cms-font-heading:${fontStack(theme.fonts.heading)}`);
  if (theme?.fonts?.body) declarations.push(`--cms-font-body:${fontStack(theme.fonts.body)}`);

  const faces = (theme?.fontFaces ?? []).map(
    (face) =>
      `@font-face{font-family:"${face.family}";src:url("${prefixUrl(basePath, face.src)}") format("woff2");font-weight:${face.weight ?? "400"};font-style:${face.style ?? "normal"};font-display:swap}`,
  );
  // A page entry replaces the site background in that page's own rule, so no property of the site one leaks in.
  const pageEntries = theme?.pageBackgrounds;
  const background =
    pageId !== undefined && pageEntries && Object.hasOwn(pageEntries, pageId) ? pageEntries[pageId] : theme?.background;
  // shortcut: the plain `background` shorthand stays when no image is set (byte-identical output); drop it once a release may change bytes.
  const backgroundCss = background
    ? `background-color:var(--cms-color-bg);color:var(--cms-color-text);background-image:url("${prefixUrl(basePath, background.image)}")` +
      (background.size ? `;background-size:${background.size}` : "") +
      (background.repeat ? `;background-repeat:${background.repeat}` : "") +
      (background.attachment ? `;background-attachment:${background.attachment}` : "") +
      (background.position ? `;background-position:${background.position}` : "")
    : "background:var(--cms-color-bg);color:var(--cms-color-text)";
  const headings = theme?.fonts?.heading ? "h1,h2,h3,h4,h5,h6{font-family:var(--cms-font-heading)}" : "";
  // The carousel keeps its inline style unchanged (pages without these keys stay byte-identical), so the rules exist
  // only for the keys that are set, and `!important` is what lets a page rule win over an inline style.
  const heroTitle = [
    hero?.titleColor !== undefined ? "color:var(--cms-hero-title-color)!important" : "",
    hero?.titleSize !== undefined ? "font-size:var(--cms-hero-title-size)!important" : "",
  ].filter(Boolean);
  // The box is a page rule too (the carousel's inline style stays unchanged); its absolutely placed arrows, dots and
  // overlay sit inside it and its `overflow:hidden` clips the slides to the radius.
  const heroBox =
    hero?.layout === "contained"
      ? `${HERO_SELECTOR}{width:min(var(--cms-hero-width),100% - 2rem)!important;margin:2rem auto!important;border-radius:var(--cms-hero-radius)!important}`
      : "";
  const heroRules =
    heroBox +
    (heroTitle.length > 0 ? `${HERO_SELECTOR} h1{${heroTitle.join(";")}}` : "") +
    (hero?.arrows === "light"
      ? `${HERO_SELECTOR}>button{background:var(--cms-hero-arrow-bg)!important;color:var(--cms-hero-arrow-color)!important}`
      : "");
  // The column is `<main>` after the site header, so it exists only in the full kind (the logo-only kind has no header),
  // and it keeps 1rem from each screen edge. The header and footer are not in it, and the page background stays on `body`.
  const contentColumn =
    contentWidth !== undefined
      ? ".site-header~main{width:min(var(--cms-content-width),100% - 2rem);margin-inline:auto}"
      : "";
  const surfaceRules = surfaces.map((name) => {
    const set = theme?.surfaces?.[name] ?? {};
    const variables = SURFACE_COLOR_KEYS.filter((key) => set[key] !== undefined).map(
      (key) => `${cssName(colorTokens[key])}:${stripCss(set[key]!)}`,
    );
    return `[data-cms-surface="${name}"]{${[...variables, "background-color:var(--cms-color-bg)", "color:var(--cms-color-text)"].join(";")}}`;
  });
  // The page chrome follows the body font token when the theme sets one; without it the rule is unchanged.
  const bodyFont = theme?.fonts?.body ? "var(--cms-font-body, system-ui,sans-serif)" : "system-ui,sans-serif";
  return `${faces.join("")}:root{${declarations.join(";")}}body{margin:0;font-family:${bodyFont};${backgroundCss}}${headings}${heroRules}${contentColumn}${surfaceRules.join("")}${motionCss(theme?.motion)}${motionExtrasCss(theme?.motion, reveals)}`;
}

const escapeAttribute = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** JSON inside `<script type="application/json">`: nothing in the data can close the tag or break a line terminator. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** The configuration revision is part of the identity, so a configuration (or logo) change is a new release. */
function releaseIdOf(input: RenderInput): string {
  const { tenantId, revision, kind, configRevision } = input.identity;
  return sha256Hex(`${tenantId}|${revision}|${input.engine.version}|${kind}|${configRevision}`);
}

/** Inline executable scripts of a page (their CSP hashes go into the manifest). */
function tagScript(prepared: Prepared): string {
  const { tracking, tagLoader } = prepared.input;
  return tagBootstrap(prepared.document.site.tagManager?.containerId, tracking === true ? tagLoader : undefined);
}

/** The payload's `apiHeaders` field, or nothing: without the input the key is absent, so the bytes stay as before. */
function apiHeadersOf(input: RenderInput): Pick<SitePayload, "apiHeaders"> {
  const names = input.apiHeaders;
  return names ? { apiHeaders: { attestation: names.attestation, tenantHost: names.tenantHost } } : {};
}

/** The header's layout keys that are set; nothing when none is (the payload and the page stay as before). */
function headerLayoutOf(header: { logoSize?: string; nav?: string; navAlign?: string } | undefined) {
  const layout = {
    ...(header?.logoSize ? { logoSize: header.logoSize } : {}),
    ...(header?.nav ? { nav: header.nav } : {}),
    ...(header?.navAlign ? { navAlign: header.navAlign } : {}),
  } as NonNullable<SitePayload["chrome"]["headerLayout"]>;
  return Object.keys(layout).length > 0 ? { headerLayout: layout } : {};
}

function chromeOf(document: SiteDocument): SitePayload["chrome"] {
  const { site } = document;
  return {
    title: site.title,
    ...(site.logo ? { logo: { url: site.logo.url, alt: site.logo.alt } } : {}),
    nav: site.nav,
    menuLinks: site.menuLinks,
    menuLabel: site.menuLabel,
    closeLabel: site.closeLabel,
    ...(site.footer ? { footer: site.footer } : {}),
    ...(site.theme?.header?.surface ? { headerSurface: site.theme.header.surface } : {}),
    ...headerLayoutOf(site.theme?.header),
    ...(site.theme?.footer?.surface ? { footerSurface: site.theme.footer.surface } : {}),
  };
}

const DEFAULT_NOT_FOUND = {
  title: "Page not found",
  message: "The page you are looking for does not exist.",
  homeLabel: "Back to the home page",
};

/** The data a section shows in the HTML snapshot: the deferred part applied at `builtAt` in the site's time zone. */
function inlineData(prepared: Prepared, plan: BindingPlan): unknown {
  const items = prepared.input.data.bindings[plan.bindingKey] ?? [];
  if (plan.kind === "document") return items[0] ?? null;
  return applyDeferred(
    items,
    plan.deferred,
    todayIn(new Date(prepared.input.builtAt), prepared.document.site.timeZone),
  );
}

function payloadBindings(bound: readonly BoundSection[]): PayloadBinding[] {
  const byKey = new Map<string, { plan: BindingPlan; sections: string[] }>();
  for (const { sectionId, plan } of bound) {
    const entry = byKey.get(plan.bindingKey) ?? { plan, sections: [] };
    entry.sections.push(sectionId);
    byKey.set(plan.bindingKey, entry);
  }
  return [...byKey.values()].map(({ plan, sections }) => ({
    bindingKey: plan.bindingKey,
    path: publishedDataPath(plan.bindingKey),
    kind: plan.kind,
    sections,
    ...(plan.deferred ? { deferred: plan.deferred } : {}),
  }));
}

/** The page transition and the reveal rules, only with the `standard` preset: the theme switch wins over a section's `reveal`. */
function motionExtrasCss(preset: MotionPreset | undefined, reveals: readonly RevealValue[]): string {
  return preset === "standard" ? `${pageTransitionCss()}${revealCss(reveals)}` : "";
}

/** The instance without its `reveal` unless the theme's motion is `standard`, so no wrapper is rendered for it. */
function revealOf(prepared: Prepared, instance: ResolvedInstance): ResolvedInstance {
  if (!instance.reveal || prepared.document.site.theme?.motion === "standard") return instance;
  const { reveal: _reveal, ...rest } = instance;
  return rest;
}

/** The payload's `motion` field, or nothing: only `standard` sets it (and `<html data-cms-motion>`), so other pages stay as before. */
function motionOf(prepared: Prepared): Pick<SitePayload, "motion"> {
  return prepared.document.site.theme?.motion === "standard" ? { motion: "standard" } : {};
}

/** The payload's `basePath` field, or nothing: at `/` the key is absent, so the bytes stay as before. */
function basePathOf(prepared: Prepared): Pick<SitePayload, "basePath"> {
  return prepared.basePath === "/" ? {} : { basePath: prepared.basePath };
}

function documentHtml(
  prepared: Prepared,
  payload: SitePayload,
  headTags: string,
  jsonLd: readonly unknown[],
  pageId?: string,
): string {
  const { document, input } = prepared;
  const releaseMeta = `${input.identity.tenantId} ${releaseIdOf(input)} ${input.identity.kind} ${input.identity.revision} ${input.identity.configRevision}`;
  const tag = tagScript(prepared);
  const containerId = document.site.tagManager?.containerId;
  const head =
    headTags +
    `<meta name="cms-release" content="${escapeAttribute(releaseMeta)}"/>` +
    `<style>${themeCss(document.site, prepared.surfaces, prepared.reveals, pageId, prepared.basePath)}</style>` +
    `<script${containerId ? ` data-tag-container="${escapeAttribute(containerId)}"` : ""}>${tag}</script>` +
    jsonLd.map((block) => `<script type="application/ld+json">${serializeJsonLd(block)}</script>`).join("");
  const tree = renderToString(
    createElement(SiteDocumentTree, {
      lang: document.site.locale,
      payload,
      api: INERT_API,
      renderMarkdown: renderMarkdownServer,
    }),
  );
  const tail = `<script type="application/json" id="__cms_data">${scriptJson(payload)}</script><script type="module" src="${prefixUrl(prepared.basePath, prepared.runtimePath)}"></script>`;
  // React writes its own hoisted head tags (image preloads) into <head>; the engine's tags go first.
  const headAt = tree.indexOf("<head>");
  const bodyAt = tree.lastIndexOf("</body>");
  if (headAt < 0 || bodyAt < 0) throw new Error("The document tree did not render a head and a body");
  const afterHead = headAt + "<head>".length;
  const html = `<!DOCTYPE html>${tree.slice(0, afterHead)}${head}${tree.slice(afterHead, bodyAt)}${tail}${tree.slice(bodyAt)}`;
  // Last line for URLs a component builds itself; payload URLs are already prefixed and never twice.
  return prefixHtmlUrls(prepared.basePath, html);
}

function pageHtml(prepared: Prepared, page: Page): string {
  const { document, input } = prepared;
  const bound = prepared.bindingsByPage.get(page.route) ?? [];
  const sectionPlans = new Map(bound.map((entry) => [entry.sectionId, entry.plan]));
  const plan = resolve(document.tenant, page.route);
  const withData = {
    ...plan,
    slots: plan.slots.map((slot) => ({
      ...slot,
      instances: slot.instances.map((resolved) => {
        const instance = revealOf(prepared, resolved);
        const bindingPlan = sectionPlans.get(instance.sectionId);
        return bindingPlan
          ? { ...instance, props: { ...instance.props, __data: inlineData(prepared, bindingPlan) } }
          : instance;
      }),
    })),
  };
  const payload: SitePayload = {
    v: 1,
    kind: input.identity.kind,
    locale: document.site.locale,
    timeZone: document.site.timeZone,
    chrome: prefixPayloadUrls(prepared.basePath, chromeOf(document)),
    plan: prefixPayloadUrls(prepared.basePath, withData),
    // The browser only needs the current page, not the whole site configuration.
    tenant: { ...document.tenant, pages: [page] },
    dataRevision: input.data.dataRevision,
    snapshotDay: todayIn(new Date(input.builtAt), document.site.timeZone),
    bindings: payloadBindings(bound),
    ...apiHeadersOf(input),
    ...basePathOf(prepared),
    ...motionOf(prepared),
  };
  return documentHtml(
    prepared,
    payload,
    pageHeadTags(document, page, prepared.basePath),
    jsonLdBlocks(document, page),
    page.id,
  );
}

function notFoundHtml(prepared: Prepared): string {
  const { document, input } = prepared;
  const payload: SitePayload = {
    v: 1,
    kind: input.identity.kind,
    locale: document.site.locale,
    timeZone: document.site.timeZone,
    chrome: prefixPayloadUrls(prepared.basePath, chromeOf(document)),
    notFound: document.site.notFound ?? DEFAULT_NOT_FOUND,
    dataRevision: input.data.dataRevision,
    snapshotDay: todayIn(new Date(input.builtAt), document.site.timeZone),
    bindings: [],
    ...apiHeadersOf(input),
    ...basePathOf(prepared),
    ...motionOf(prepared),
  };
  return documentHtml(prepared, payload, notFoundHeadTags(prepared.basePath), []);
}

/** Release path of a route: `/` → `/index.html`, `/a/b` → `/a/b.html`. */
export function routeFile(route: string): string {
  return route === "/" ? "/index.html" : `${route}.html`;
}

function file(path: string, content: Uint8Array | string, type: string, cache: ReleaseCacheClass): ReleaseFile {
  const bytes = typeof content === "string" ? utf8(content) : content;
  return { path, content: bytes, sha256: sha256Hex(bytes), type, cache };
}

function dataFiles(prepared: Prepared): { files: ReleaseFile[]; entries: ReleaseDataEntry[] } {
  const byKey = new Map<string, { plan: BindingPlan; sections: string[] }>();
  for (const page of prepared.document.tenant.pages) {
    for (const { sectionId, plan } of prepared.bindingsByPage.get(page.route) ?? []) {
      const entry = byKey.get(plan.bindingKey) ?? { plan, sections: [] };
      if (!entry.sections.includes(sectionId)) entry.sections.push(sectionId);
      byKey.set(plan.bindingKey, entry);
    }
  }
  const files: ReleaseFile[] = [];
  const entries: ReleaseDataEntry[] = [];
  for (const key of [...byKey.keys()].sort()) {
    const { plan, sections } = byKey.get(key)!;
    const body: PublishedData = {
      schema: 1,
      bindingKey: key,
      dataRevision: prepared.input.data.dataRevision,
      configRevision: prepared.input.identity.configRevision,
      generatedAt: prepared.input.builtAt,
      kind: plan.kind,
      items: [...(prepared.input.data.bindings[key] ?? [])],
      ...(plan.deferred ? { deferred: plan.deferred } : {}),
    };
    files.push(file(publishedDataPath(key), `${JSON.stringify(body)}\n`, "application/json", "data"));
    entries.push({ bindingKey: key, path: publishedDataPath(key), sections });
  }
  return { files, entries };
}

/** Security headers of every file; the script policy lists the release's inline-script hashes instead of `'unsafe-inline'`. */
function securityHeaders(hashes: readonly string[], origins: CspOrigins = {}): Record<string, string> {
  const scripts = ["'self'", ...hashes.map((hash) => `'${hash}'`), ...(origins.script ?? [])];
  const connect = ["'self'", ...(origins.connect ?? [])];
  const frame = origins.frame && origins.frame.length > 0 ? origins.frame : ["'none'"];
  return {
    "Content-Security-Policy": [
      "default-src 'self'",
      `script-src ${scripts.join(" ")}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      `connect-src ${connect.join(" ")}`,
      `frame-src ${frame.join(" ")}`,
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
    "Strict-Transport-Security": "max-age=31536000",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
}

/**
 * Renders a whole release: HTML per route, `404.html`, `robots.txt`, `sitemap.xml`, the engine files, one data file
 * per public binding and the schema-4 manifest `/cms-release.json`. On any problem: `ok: false` and no file at all.
 */
export function renderRelease(input: RenderInput): RenderReleaseResult {
  const checked = prepare(input);
  if (!checked.ok) return { ok: false, problems: checked.problems };
  const { prepared } = checked;
  const { document } = prepared;

  const files: ReleaseFile[] = [];
  const routes: Record<string, string> = {};
  for (const page of document.tenant.pages) {
    routes[page.route] = routeFile(page.route);
    files.push(file(routeFile(page.route), pageHtml(prepared, page), HTML, "page"));
  }
  files.push(file("/404.html", notFoundHtml(prepared), HTML, "page"));
  files.push(file("/robots.txt", robotsTxt(document), "text/plain; charset=utf-8", "page"));
  files.push(file("/sitemap.xml", sitemapXml(document), "application/xml; charset=utf-8", "page"));
  for (const engineFile of input.engine.files) {
    files.push(
      file(
        engineFile.path,
        engineFile.content,
        engineFile.type,
        RUNTIME_PATH_PATTERN.test(engineFile.path) ? "immutable" : "page",
      ),
    );
  }
  for (const asset of input.assets ?? []) files.push(file(asset.path, asset.content, asset.type, "immutable"));
  const data = dataFiles(prepared);
  files.push(...data.files);
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  // Self-check: an engine-owned URL (runtime, data, assets, icon) with no file in the release would answer 404
  // under the prefix, so the release is refused instead of shipped broken.
  const dangling = danglingEngineUrls(
    prepared.basePath,
    files.filter((f) => f.type === HTML).map((f) => new TextDecoder().decode(f.content)),
    new Set(files.map((f) => f.path)),
  );
  if (dangling.length > 0)
    return {
      ok: false,
      problems: dangling.map((url) => problem("dangling_url", `The release emits ${url} but holds no such file`)),
    };

  const inlineScriptHashes = [cspHash(tagScript(prepared))];
  const manifest: ReleaseManifest = {
    schema: 4,
    release: {
      id: releaseIdOf(input),
      tenantId: input.identity.tenantId,
      revision: input.identity.revision,
      configRevision: input.identity.configRevision,
      engineVersion: input.engine.version,
      kind: input.identity.kind,
      builtAt: input.builtAt,
      dataRevision: input.data.dataRevision,
    },
    site: { origin: prepared.origin },
    files: Object.fromEntries(
      files.map((f) => [f.path, { sha256: f.sha256, bytes: f.content.length, type: f.type, cache: f.cache }]),
    ),
    routes,
    notFound: "/404.html",
    urlStyle: { cleanUrls: true, trailingSlash: false },
    redirects: redirectsOf(input.document).map(({ from, to }) => ({ from, to, status: 301 as const })),
    headerSets: { security: securityHeaders(inlineScriptHashes, input.cspOrigins) },
    headerRules: [
      { match: "/**", set: "security" },
      { match: "/_cms/static/**", cache: "immutable" },
      ...(input.assets && input.assets.length > 0 ? [{ match: "/_cms/assets/**", cache: "immutable" as const }] : []),
      { match: "/_cms/data/**", cache: "data", noindex: true },
      { match: RELEASE_MANIFEST_PATH, cache: "no-cache", noindex: true },
    ],
    proxies:
      input.standalone === true
        ? []
        : [{ pathPrefix: "/api/", upstream: "platform-api", required: true, cache: "no-store", noindex: true }],
    requires:
      input.standalone === true
        ? ["headers", "redirects", "cleanUrls", "notFound"]
        : ["headers", "redirects", "proxy", "cleanUrls", "notFound"],
    inlineScriptHashes,
    ...(data.entries.length > 0 ? { data: data.entries } : {}),
  };
  files.push(file(RELEASE_MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "application/json", "no-cache"));
  return { ok: true, files, manifest };
}

/** Renders one route with the same checks and code as {@link renderRelease} (previews). `"/404"` renders the not-found page. */
export function renderPage(input: RenderInput, route: string): RenderPageResult {
  const checked = prepare(input);
  if (!checked.ok) return { ok: false, problems: checked.problems };
  if (route === "/404") return { ok: true, html: notFoundHtml(checked.prepared) };
  const page = checked.prepared.document.tenant.pages.find((p) => p.route === route);
  if (!page) return { ok: false, problems: [problem("unknown_route", "The document has no page with this route")] };
  return { ok: true, html: pageHtml(checked.prepared, page) };
}

/** The binding plans of a document by `bindingKey`, for the API to read exactly the superset each key names. */
export function bindingPlansOf(document: SiteDocument): BindingPlan[] {
  const plans = new Map<string, BindingPlan>();
  for (const page of document.tenant.pages) {
    for (const slot of resolve(document.tenant, page.route).slots) {
      for (const instance of slot.instances) {
        if (!instance.binding) continue;
        const planned = planBinding(instance.binding as DataBinding);
        if (planned.ok) plans.set(planned.plan.bindingKey, planned.plan);
      }
    }
  }
  return [...plans.values()].sort((a, b) => (a.bindingKey < b.bindingKey ? -1 : 1));
}
