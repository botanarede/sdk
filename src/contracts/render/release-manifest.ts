/**
 * Release manifest, schema 4.
 *
 * The host-neutral description of one static release that the SDK render engine produces (`/cms-release.json`).
 * It names files with hashes and cache classes, routes, redirects, header sets and rules, symbolic proxy upstreams,
 * required host capabilities, the theme CSS contract number, the inline-script hashes and the bound public data
 * files. It never names a service,
 * region, API origin, host site or table name: a host adapter (`HostConfigWriter`) resolves the symbolic
 * upstreams from its own configuration.
 */
import { z } from "zod";
import { PUBLISHED_TEXT_PATH_PATTERN, TextLocaleSchema } from "./published-text.js";

/**
 * How a host caches a file. `data` is a public file that changes without a page release: a bound data file
 * (`/_cms/data/<bindingKey>.json`) or a text file (`/_cms/text/<locale>.json`).
 */
export const RELEASE_CACHE_CLASSES = ["page", "immutable", "no-cache", "data"] as const;
export const ReleaseCacheClassSchema = z.enum(RELEASE_CACHE_CLASSES);
export type ReleaseCacheClass = z.infer<typeof ReleaseCacheClassSchema>;

/** Capabilities a host must offer to serve the release as designed; a writer missing one refuses. */
export const RELEASE_REQUIREMENTS = ["headers", "redirects", "proxy", "cleanUrls", "notFound"] as const;
export const ReleaseRequirementSchema = z.enum(RELEASE_REQUIREMENTS);
export type ReleaseRequirement = z.infer<typeof ReleaseRequirementSchema>;

const SHA256_HEX = /^[a-f0-9]{64}$/;
/** A release path: absolute, no `..`, no query, no host. */
const RELEASE_PATH = /^\/(?:[A-Za-z0-9._~-]+\/)*[A-Za-z0-9._~-]*$/;
const BINDING_KEY = /^[a-f0-9]{16}$/;
/** Symbolic upstream name, e.g. `platform-api`. Never a URL, service id or region. */
const UPSTREAM_NAME = /^[a-z][a-z0-9-]{0,62}$/;

export const ReleaseFileEntrySchema = z.object({
  sha256: z.string().regex(SHA256_HEX),
  bytes: z.number().int().nonnegative(),
  type: z.string().min(1),
  cache: ReleaseCacheClassSchema,
});
export type ReleaseFileEntry = z.infer<typeof ReleaseFileEntrySchema>;

export const ReleaseRedirectSchema = z.object({
  from: z.string().regex(RELEASE_PATH),
  to: z.string().regex(RELEASE_PATH),
  status: z.literal(301),
});

export const ReleaseHeaderRuleSchema = z.object({
  /** Glob over release paths (`/**`, `/_cms/static/**`). */
  match: z.string().regex(/^\/[A-Za-z0-9._~*/-]*$/),
  set: z.string().optional(),
  cache: ReleaseCacheClassSchema.optional(),
  noindex: z.boolean().optional(),
});

export const ReleaseProxySchema = z.object({
  pathPrefix: z.string().regex(/^\/[a-z0-9-]+\/$/),
  upstream: z.string().regex(UPSTREAM_NAME),
  required: z.boolean(),
  cache: z.literal("no-store"),
  noindex: z.boolean(),
});

export const ReleaseDataEntrySchema = z.object({
  bindingKey: z.string().regex(BINDING_KEY),
  path: z.string().regex(/^\/_cms\/data\/[a-f0-9]{16}\.json$/),
  /** Section ids, in page order, that render this binding. */
  sections: z.array(z.string().min(1)).min(1),
});
export type ReleaseDataEntry = z.infer<typeof ReleaseDataEntrySchema>;

export const ReleaseTextEntrySchema = z.object({
  locale: TextLocaleSchema,
  path: z.string().regex(PUBLISHED_TEXT_PATH_PATTERN),
});
export type ReleaseTextEntry = z.infer<typeof ReleaseTextEntrySchema>;

export const ReleaseManifestSchema = z
  .object({
    schema: z.literal(4),
    /** Version of the theme CSS contract the pages of this release were rendered against. */
    themeCssContract: z.number().int().positive(),
    release: z
      .object({
        /** SHA-256 of `tenantId|revision|engineVersion|kind`. */
        id: z.string().regex(SHA256_HEX),
        tenantId: z.string().min(1),
        revision: z.number().int().nonnegative(),
        configRevision: z.string().regex(SHA256_HEX),
        engineVersion: z.string().min(1),
        kind: z.enum(["full", "logo-only"]),
        builtAt: z.string().datetime(),
        dataRevision: z.number().int().nonnegative(),
        /** Revision of the text release the pages were rendered with; absent reads as 0. */
        textRevision: z.number().int().nonnegative().optional(),
      })
      .passthrough(),
    site: z.object({ origin: z.string().url() }).passthrough(),
    files: z.record(z.string().regex(RELEASE_PATH), ReleaseFileEntrySchema),
    routes: z.record(z.string().regex(RELEASE_PATH), z.string().regex(RELEASE_PATH)),
    notFound: z.string().regex(RELEASE_PATH),
    urlStyle: z.object({ cleanUrls: z.boolean(), trailingSlash: z.boolean() }),
    redirects: z.array(ReleaseRedirectSchema),
    headerSets: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), z.record(z.string(), z.string())),
    headerRules: z.array(ReleaseHeaderRuleSchema),
    proxies: z.array(ReleaseProxySchema),
    requires: z.array(ReleaseRequirementSchema),
    /** CSP source expressions (`sha256-<base64>`) of every executable inline script in the release. */
    inlineScriptHashes: z.array(z.string().regex(/^sha256-[A-Za-z0-9+/]+={0,2}$/)),
    data: z.array(ReleaseDataEntrySchema).optional(),
    text: z.array(ReleaseTextEntrySchema).optional(),
  })
  .passthrough();
export type ReleaseManifest = z.infer<typeof ReleaseManifestSchema>;

/** One file of a release, with its bytes. The manifest's `files` entry for `path` describes the same bytes. */
export interface ReleaseFile {
  readonly path: string;
  readonly content: Uint8Array;
  readonly sha256: string;
  readonly type: string;
  readonly cache: ReleaseCacheClass;
}

/** The manifest's own path in a release. */
export const RELEASE_MANIFEST_PATH = "/cms-release.json";
