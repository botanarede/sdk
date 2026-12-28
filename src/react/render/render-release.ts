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
  SiteDocumentSchema,
  type SiteDocument,
  type SiteSettings,
} from "../../schema/site-document.js";
import { SURFACE_NAMES, type DataBinding, type Page, type SurfaceName } from "../../schema/tenant-config.js";
import type { RevealValue } from "../../motion/index.js";
import type { ApiHeaderNames } from "../../contracts/api-headers.js";
import { AttestationConfigSchema, type AttestationConfig } from "../../attestation/index.js";
import {
  RELEASE_MANIFEST_PATH,
  type ReleaseCacheClass,
  type ReleaseDataEntry,
  type ReleaseFile,
  type ReleaseManifest,
  type ReleaseTextEntry,
} from "../../contracts/render/release-manifest.js";
import { publishedDataPath, type PublishedData } from "../../contracts/render/published-data.js";
import { publishedTextPath, TextLocaleSchema, type PublishedText } from "../../contracts/render/published-text.js";
import type { MissingText, RenderProblem } from "../../contracts/render/render-problem.js";
import { applyDeferred, planBinding, todayIn, type BindingPlan } from "../../render/binding.js";
import { checkExportConfig, logoOnlyProblems, redirectsOf } from "../../render/export-checks.js";
import { cspHash, sha256Hex, utf8 } from "../../render/hash.js";
import { THEME_CSS_PATH, themeCss, themeCssContract } from "../../render/theme-css.js";
import type { PayloadBinding, SitePayload } from "../../render/site-payload.js";
import {
  alternatesOf,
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
import { setUiTextOverrides } from "../../text/ambient.js";
import { uiText } from "../../text/index.js";
import { localePath } from "../../render/locale-links.js";
import { localizeDocument, type LocalizedDocument } from "./locales.js";
import { extractText } from "../../text/document.js";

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
  /** Revision of the published texts, monotonic per tenant, stamped by the API. Absent reads as 0. */
  readonly textRevision?: number;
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
   * The attestation provider the browser runtime uses, written into every page payload. Public values only. Omitted:
   * the payload has no `attestation` key and the runtime uses the development adapter, which a production server
   * refuses. The provider's origins go in {@link RenderInput.cspOrigins}.
   */
  readonly attestation?: AttestationConfig;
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
  | {
      readonly ok: true;
      readonly files: readonly ReleaseFile[];
      readonly manifest: ReleaseManifest;
      /** With two or more locales: the texts each translation does not give. The default text shows instead. */
      readonly missingText?: readonly MissingText[];
    }
  | { readonly ok: false; readonly problems: readonly RenderProblem[] };

export type RenderPageResult =
  { readonly ok: true; readonly html: string } | { readonly ok: false; readonly problems: readonly RenderProblem[] };

export const RUNTIME_PATH_PATTERN = /^\/_cms\/static\/runtime\.([a-f0-9]{16})\.js$/;
const ENGINE_FILE_PATH = /^\/(?:_cms\/static\/[A-Za-z0-9._-]+|icon\.svg)$/;
/** A script named by its content hash: the runtime bundle and the chunks it loads on demand. */
const HASHED_SCRIPT_PATH = /^\/_cms\/static\/[a-z-]+\.([a-f0-9]{16})\.js$/;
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
  /** The non-default locales, each with its document; empty with one locale. */
  readonly locales: readonly LocalizedDocument[];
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
  const { textRevision } = input.data;
  if (textRevision !== undefined && (!Number.isInteger(textRevision) || textRevision < 0))
    problems.push(problem("invalid_binding_data", "textRevision must be a non-negative integer"));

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
    const hashed = HASHED_SCRIPT_PATH.exec(file.path);
    if (hashed && sha256Hex(file.content).slice(0, 16) !== hashed[1]) {
      const what = RUNTIME_PATH_PATTERN.test(file.path) ? "The runtime bundle" : "An engine script";
      problems.push(problem("missing_engine_asset", `${what} does not match its content hash`));
    }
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
  if (input.attestation !== undefined && !AttestationConfigSchema.safeParse(input.attestation).success)
    problems.push(problem("invalid_attestation", "attestation is not a supported provider configuration"));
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
        // A component can name a theme surface in its own props: FloatingContact's button, or ItemShowcase's list card.
        const componentSurface =
          instance.componentType === "FloatingContact" && typeof instance.props.surface === "string"
            ? { name: instance.props.surface as SurfaceName, field: "surface" }
            : instance.componentType === "ItemShowcase" && typeof instance.props.cardSurface === "string"
              ? { name: instance.props.cardSurface as SurfaceName, field: "cardSurface" }
              : undefined;
        if (componentSurface) {
          usedSurfaces.add(componentSurface.name);
          if (!document.site.theme?.surfaces?.[componentSurface.name])
            problems.push(
              problem(
                "theme_surface_undefined",
                "The component names a surface the theme does not define",
                `${page.route} ${instance.sectionId} ${componentSurface.field}`,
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
      locales: (document.site.locales ?? []).slice(1).map((locale) => localizeDocument(document, locale)),
    },
  };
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

/** The payload's `attestation` field, or nothing: without the input the key is absent, so the bytes stay as before. */
function attestationOf(input: RenderInput): Pick<SitePayload, "attestation"> {
  return input.attestation ? { attestation: AttestationConfigSchema.parse(input.attestation) } : {};
}

/** The header's layout keys that are set; nothing when none is (the payload and the page stay as before). */
function headerLayoutOf(
  header: { logoSize?: string; nav?: string; navAlign?: string; menuButton?: string } | undefined,
) {
  const layout = {
    ...(header?.logoSize ? { logoSize: header.logoSize } : {}),
    ...(header?.nav ? { nav: header.nav } : {}),
    ...(header?.navAlign ? { navAlign: header.navAlign } : {}),
    ...(header?.menuButton ? { menuButton: header.menuButton } : {}),
  } as NonNullable<SitePayload["chrome"]["headerLayout"]>;
  return Object.keys(layout).length > 0 ? { headerLayout: layout } : {};
}

/** The switcher's links to `route` in every locale, the page's own marked; nothing with one locale. */
function languagesOf(site: SiteSettings, route: string): Pick<SitePayload["chrome"], "languages"> {
  const locales = site.locales ?? [];
  if (locales.length < 2) return {};
  return {
    languages: locales.map(({ code, label }, index) => ({
      code,
      ...(label ? { label } : {}),
      href: index === 0 ? route : localePath(code, route),
      ...(code === site.locale ? { current: true as const } : {}),
    })),
  };
}

/** The payload's `dir` field, or nothing: only a locale that sets one, so other pages stay as before. */
function dirOf(site: SiteSettings): Pick<SitePayload, "dir"> {
  const dir = site.locales?.find((entry) => entry.code === site.locale)?.dir;
  return dir ? { dir } : {};
}

function chromeOf(document: SiteDocument, route: string): SitePayload["chrome"] {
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
    ...(site.theme?.footer?.layout ? { footerLayout: site.theme.footer.layout } : {}),
    ...languagesOf(site, route),
    ...(site.uiText ? { uiText: site.uiText } : {}),
  };
}

const defaultNotFound = (site: SiteSettings) => ({
  title: uiText("ui.notFound.title", site.uiText),
  message: uiText("ui.notFound.message", site.uiText),
  homeLabel: uiText("ui.notFound.home", site.uiText),
});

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

/** The payload's `textRevision` field, or nothing: at 0 the key is absent, so the bytes stay as before. */
function textRevisionOf(input: RenderInput): Pick<SitePayload, "textRevision"> {
  return input.data.textRevision ? { textRevision: input.data.textRevision } : {};
}

/** The payload's `basePath` field, or nothing: at `/` the key is absent, so the bytes stay as before. */
function basePathOf(prepared: Prepared): Pick<SitePayload, "basePath"> {
  return prepared.basePath === "/" ? {} : { basePath: prepared.basePath };
}

function documentHtml(prepared: Prepared, payload: SitePayload, headTags: string, jsonLd: readonly unknown[]): string {
  const { document, input } = prepared;
  const releaseMeta = `${input.identity.tenantId} ${releaseIdOf(input)} ${input.identity.kind} ${input.identity.revision} ${input.identity.configRevision}`;
  const tag = tagScript(prepared);
  const containerId = document.site.tagManager?.containerId;
  const head =
    headTags +
    `<meta name="cms-release" content="${escapeAttribute(releaseMeta)}"/>` +
    `<link rel="stylesheet" href="${prefixUrl(prepared.basePath, THEME_CSS_PATH)}"/>` +
    `<script${containerId ? ` data-tag-container="${escapeAttribute(containerId)}"` : ""}>${tag}</script>` +
    jsonLd.map((block) => `<script type="application/ld+json">${serializeJsonLd(block)}</script>`).join("");
  // The render is synchronous, so the site's `ui.*` replacements apply to this page only.
  const previous = setUiTextOverrides(payload.chrome.uiText);
  let tree: string;
  try {
    tree = renderToString(
      createElement(SiteDocumentTree, {
        lang: document.site.locale,
        payload,
        api: INERT_API,
        renderMarkdown: renderMarkdownServer,
      }),
    );
  } finally {
    setUiTextOverrides(previous);
  }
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

/** The page of `route` in the document being rendered; `localized` names the locale's prefix, absent for the default. */
function pageHtml(prepared: Prepared, page: Page, localized?: string): string {
  const { document, input } = prepared;
  const route = localized === undefined ? page.route : localePath(localized, page.route);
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
    chrome: prefixPayloadUrls(prepared.basePath, chromeOf(document, page.route)),
    plan: prefixPayloadUrls(prepared.basePath, withData),
    // The browser only needs the current page, not the whole site configuration.
    tenant: { ...document.tenant, pages: [page] },
    dataRevision: input.data.dataRevision,
    snapshotDay: todayIn(new Date(input.builtAt), document.site.timeZone),
    bindings: payloadBindings(bound),
    ...textRevisionOf(input),
    ...apiHeadersOf(input),
    ...attestationOf(input),
    ...basePathOf(prepared),
    ...motionOf(prepared),
    ...dirOf(document.site),
  };
  const alternates = alternatesOf(document, page.route);
  return documentHtml(
    prepared,
    payload,
    pageHeadTags(document, page, prepared.basePath, { route, alternates }),
    jsonLdBlocks(document, page, localized),
  );
}

function notFoundHtml(prepared: Prepared): string {
  const { document, input } = prepared;
  const payload: SitePayload = {
    v: 1,
    kind: input.identity.kind,
    locale: document.site.locale,
    timeZone: document.site.timeZone,
    chrome: prefixPayloadUrls(prepared.basePath, chromeOf(document, "/")),
    notFound: document.site.notFound ?? defaultNotFound(document.site),
    dataRevision: input.data.dataRevision,
    snapshotDay: todayIn(new Date(input.builtAt), document.site.timeZone),
    bindings: [],
    ...textRevisionOf(input),
    ...apiHeadersOf(input),
    ...attestationOf(input),
    ...basePathOf(prepared),
    ...motionOf(prepared),
    ...dirOf(document.site),
  };
  return documentHtml(prepared, payload, notFoundHeadTags(prepared.basePath), []);
}

/** The default document and, per other locale, its document; `code` is the locale's route prefix. */
function localeDocuments(prepared: Prepared): { prepared: Prepared; code?: string }[] {
  return [
    { prepared },
    ...prepared.locales.map(({ document }) => ({
      prepared: { ...prepared, document },
      code: document.site.locale,
    })),
  ];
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

/**
 * One text file per locale. A locale that is not a BCP 47 tag has no safe file name, so it gets no file: the pages
 * keep the texts of their render.
 */
function textFiles(prepared: Prepared): { files: ReleaseFile[]; entries: ReleaseTextEntry[] } {
  const files: ReleaseFile[] = [];
  const entries: ReleaseTextEntry[] = [];
  const catalogues = [
    { code: prepared.document.site.locale, texts: extractText(prepared.document) },
    ...prepared.locales.map(({ document, texts }) => ({ code: document.site.locale, texts })),
  ];
  for (const { code, texts } of catalogues) {
    const locale = TextLocaleSchema.safeParse(code);
    if (!locale.success) continue;
    const path = publishedTextPath(locale.data);
    const body: PublishedText = {
      locale: locale.data,
      textRevision: prepared.input.data.textRevision ?? 0,
      configRevision: prepared.input.identity.configRevision,
      text: texts,
    };
    files.push(file(path, `${JSON.stringify(body)}\n`, "application/json", "data"));
    entries.push({ locale: locale.data, path });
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
 * Renders a whole release: HTML per route, `404.html`, `robots.txt`, `sitemap.xml`, the one shared theme
 * stylesheet `/_cms/theme.css`, the engine files, one data file per public binding, the text file of the site locale and
 * the schema-4 manifest
 * `/cms-release.json`. On any problem: `ok: false` and no file at all.
 */
export function renderRelease(input: RenderInput): RenderReleaseResult {
  const checked = prepare(input);
  if (!checked.ok) return { ok: false, problems: checked.problems };
  const { prepared } = checked;
  const { document } = prepared;

  const files: ReleaseFile[] = [];
  const routes: Record<string, string> = {};
  for (const { prepared: localized, code } of localeDocuments(prepared)) {
    for (const page of localized.document.tenant.pages) {
      const route = code === undefined ? page.route : localePath(code, page.route);
      // The home of a locale is its directory's index.
      const path = code !== undefined && page.route === "/" ? `${route}/index.html` : routeFile(route);
      routes[route] = path;
      files.push(file(path, pageHtml(localized, page, code), HTML, "page"));
    }
  }
  files.push(file("/404.html", notFoundHtml(prepared), HTML, "page"));
  files.push(file("/robots.txt", robotsTxt(document), "text/plain; charset=utf-8", "page"));
  files.push(file("/sitemap.xml", sitemapXml(document), "application/xml; charset=utf-8", "page"));
  const theme = themeCss(document.site, prepared.surfaces, prepared.reveals, prepared.basePath);
  files.push(file(THEME_CSS_PATH, theme, "text/css; charset=utf-8", "no-cache"));
  for (const engineFile of input.engine.files) {
    files.push(
      file(
        engineFile.path,
        engineFile.content,
        engineFile.type,
        HASHED_SCRIPT_PATH.test(engineFile.path) ? "immutable" : "page",
      ),
    );
  }
  for (const asset of input.assets ?? []) files.push(file(asset.path, asset.content, asset.type, "immutable"));
  const data = dataFiles(prepared);
  files.push(...data.files);
  const text = textFiles(prepared);
  files.push(...text.files);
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
    themeCssContract,
    release: {
      id: releaseIdOf(input),
      tenantId: input.identity.tenantId,
      revision: input.identity.revision,
      configRevision: input.identity.configRevision,
      engineVersion: input.engine.version,
      kind: input.identity.kind,
      builtAt: input.builtAt,
      dataRevision: input.data.dataRevision,
      ...textRevisionOf(input),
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
      { match: THEME_CSS_PATH, cache: "no-cache" },
      { match: "/_cms/static/**", cache: "immutable" },
      ...(input.assets && input.assets.length > 0 ? [{ match: "/_cms/assets/**", cache: "immutable" as const }] : []),
      { match: "/_cms/data/**", cache: "data", noindex: true },
      ...(text.entries.length > 0 ? [{ match: "/_cms/text/**", cache: "data" as const, noindex: true }] : []),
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
    ...(text.entries.length > 0 ? { text: text.entries } : {}),
  };
  files.push(file(RELEASE_MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "application/json", "no-cache"));
  const missingText = prepared.locales.flatMap((locale) => locale.missing);
  return { ok: true, files, manifest, ...(prepared.locales.length > 0 ? { missingText } : {}) };
}

/** Renders one route with the same checks and code as {@link renderRelease} (previews). `"/404"` renders the not-found page. */
export function renderPage(input: RenderInput, route: string): RenderPageResult {
  const checked = prepare(input);
  if (!checked.ok) return { ok: false, problems: checked.problems };
  if (route === "/404") return { ok: true, html: notFoundHtml(checked.prepared) };
  for (const { prepared, code } of localeDocuments(checked.prepared)) {
    const page = prepared.document.tenant.pages.find(
      (p) => (code === undefined ? p.route : localePath(code, p.route)) === route,
    );
    if (page) return { ok: true, html: pageHtml(prepared, page, code) };
  }
  return { ok: false, problems: [problem("unknown_route", "The document has no page with this route")] };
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
