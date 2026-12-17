/**
 * Pure deploy generators. No I/O, no fetch, no node: imports, no environment reads.
 *
 * This module does NOT import from "./index.js" to avoid a dependency cycle:
 * index.ts re-exports these functions, so importing the contract types back would
 * form a cycle that pnpm verify (scripts/verify-boundaries.mjs) fails. Instead we
 * declare local mirror type aliases with the exact shapes of the contracts.
 * The exported functions are bound to the real contract types in index.ts, so any
 * drift fails typecheck.
 */
import type { ReleaseManifest, ReleaseRequirement } from "../contracts/index.js";

// -----------------------------------------------------------------------------
// Local Mirror Types (mirrors of contracts in ./index.ts to avoid import cycle)
// -----------------------------------------------------------------------------

/** Local mirror of DeployTarget from ./index.ts */
type DeployTarget = "github-pages" | "cloudflare-pages" | "netlify";

/** Local mirror of HostTarget from ./index.ts */
interface HostTarget {
  readonly target: DeployTarget;
  readonly projectName: string;
  readonly branch?: string;
  readonly basePath?: string;
}

/** Local mirror of DeployCapabilities from ./index.ts */
type DeployCapabilities = Readonly<Record<ReleaseRequirement, boolean>>;

/** Local mirror of DeployGap from ./index.ts */
interface DeployGap {
  readonly requirement: ReleaseRequirement;
  readonly effect: string;
}

/** Local mirror of DeployConfigFiles from ./index.ts */
interface DeployConfigFiles {
  readonly path: string;
  readonly content: string;
}

/** Local mirror of DeployPlan from ./index.ts */
interface DeployPlan {
  readonly target: DeployTarget;
  readonly capabilities: DeployCapabilities;
  readonly files: readonly DeployConfigFiles[];
  readonly gaps: readonly DeployGap[];
}

/** Local mirror of GitHubPagesArtifact from ./index.ts */
interface GitHubPagesArtifact {
  readonly outputDir: string;
  readonly gaps: readonly DeployGap[];
  readonly environment: "github-pages";
  readonly permissions: {
    readonly pages: "write";
    readonly idToken: "write";
  };
}

// -----------------------------------------------------------------------------
// Cache-Control Values (restated locally; deploy cannot import operations)
// -----------------------------------------------------------------------------

const CACHE_HEADERS: Record<string, string | undefined> = {
  page: undefined,
  immutable: "public, max-age=31536000, immutable",
  "no-cache": "no-cache",
  data: "public, max-age=60",
};

// -----------------------------------------------------------------------------
// Capability Matrix
// -----------------------------------------------------------------------------

const CAPABILITIES: Record<DeployTarget, DeployCapabilities> = {
  "github-pages": { headers: false, redirects: false, proxy: false, cleanUrls: true, notFound: true },
  "cloudflare-pages": { headers: true, redirects: true, proxy: false, cleanUrls: true, notFound: true },
  netlify: { headers: true, redirects: true, proxy: true, cleanUrls: true, notFound: true },
};

// -----------------------------------------------------------------------------
// Header Expansion
// -----------------------------------------------------------------------------

/**
 * Check if a header name or value contains a newline character (CR or LF).
 * Headers with newlines are skipped per AC6.
 */
function containsNewline(value: string): boolean {
  return value.includes("\r") || value.includes("\n");
}

function expandHeaders(
  rule: { set?: string; cache?: string; noindex?: boolean },
  headerSets: Record<string, Record<string, string>>,
): Map<string, string> {
  const headers = new Map<string, string>();

  // 1. Entries from named set
  if (rule.set !== undefined) {
    const set = headerSets[rule.set];
    if (set !== undefined) {
      for (const [name, value] of Object.entries(set)) {
        // AC6: skip headers whose name or value contains CR or LF
        if (containsNewline(name) || containsNewline(value)) continue;
        headers.set(name, value);
      }
    }
  }

  // 2. Cache-Control from cache class (name is constant, only check value)
  if (rule.cache !== undefined) {
    const cacheValue = CACHE_HEADERS[rule.cache];
    if (cacheValue !== undefined && !containsNewline(cacheValue)) {
      headers.set("Cache-Control", cacheValue);
    }
  }

  // 3. X-Robots-Tag when noindex (name and value are constant, no newlines)
  if (rule.noindex === true) {
    headers.set("X-Robots-Tag", "noindex");
  }

  return headers;
}

// -----------------------------------------------------------------------------
// generateHeadersFile
// -----------------------------------------------------------------------------

/**
 * Generate a Cloudflare/Netlify `_headers` file from the release manifest.
 * Returns the file content as a string, or undefined if no custom headers.
 */
export function generateHeadersFile(manifest: ReleaseManifest): string | undefined {
  const lines: string[] = [];

  for (const rule of manifest.headerRules) {
    const headers = expandHeaders(rule, manifest.headerSets);
    if (headers.size === 0) continue;

    lines.push(rule.match);
    for (const [name, value] of headers) {
      lines.push(`  ${name}: ${value}`);
    }
  }

  if (lines.length === 0) return undefined;
  return lines.join("\n") + "\n";
}

// -----------------------------------------------------------------------------
// generateRedirectsFile
// -----------------------------------------------------------------------------

/**
 * Generate a Cloudflare/Netlify `_redirects` file from the release manifest.
 * Returns the file content as a string, or undefined if no redirects.
 *
 * When `includeProxies` is true, proxy rules are appended. A host adapter
 * resolves symbolic upstream names from its own configuration.
 */
export function generateRedirectsFile(
  manifest: ReleaseManifest,
  options?: { readonly includeProxies?: boolean },
): string | undefined {
  const lines: string[] = [];

  for (const redirect of manifest.redirects) {
    lines.push(`${redirect.from} ${redirect.to} 301`);
  }

  if (options?.includeProxies === true) {
    for (const proxy of manifest.proxies) {
      lines.push(`${proxy.pathPrefix}* ${proxy.upstream} 200!`);
    }
  }

  if (lines.length === 0) return undefined;
  return lines.join("\n") + "\n";
}

// -----------------------------------------------------------------------------
// generateGitHubPagesArtifact
// -----------------------------------------------------------------------------

const GITHUB_PAGES_GAP_EFFECTS: Partial<Record<ReleaseRequirement, string>> = {
  headers: "GitHub Pages cannot serve custom response headers.",
  redirects: "GitHub Pages cannot serve the release's redirects.",
  proxy: "GitHub Pages cannot serve the release's proxy upstreams.",
};

/**
 * Generate the GitHub Pages artifact metadata from the release manifest.
 */
export function generateGitHubPagesArtifact(manifest: ReleaseManifest, outputDir?: string): GitHubPagesArtifact {
  const gaps: DeployGap[] = [];

  for (const requirement of manifest.requires) {
    const effect = GITHUB_PAGES_GAP_EFFECTS[requirement];
    if (effect !== undefined) {
      gaps.push({ requirement, effect });
    }
  }

  return {
    outputDir: outputDir ?? "out",
    gaps,
    environment: "github-pages",
    permissions: { pages: "write", idToken: "write" },
  };
}

// -----------------------------------------------------------------------------
// computeDeployPlan
// -----------------------------------------------------------------------------

const GAP_WHAT: Record<ReleaseRequirement, string> = {
  headers: "custom response headers",
  redirects: "the release's redirects",
  proxy: "the release's proxy upstreams",
  cleanUrls: "extension-less URLs",
  notFound: "the custom 404 page",
};

/**
 * Compute a deploy plan for a given target and manifest.
 * Pure function, no I/O.
 */
export function computeDeployPlan(manifest: ReleaseManifest, hostTarget: HostTarget): DeployPlan {
  const target = hostTarget.target;
  const capabilities = CAPABILITIES[target];
  const files: DeployConfigFiles[] = [];
  const gaps: DeployGap[] = [];

  // Generate files based on target
  if (target === "cloudflare-pages" || target === "netlify") {
    const headersContent = generateHeadersFile(manifest);
    if (headersContent !== undefined) {
      files.push({ path: "_headers", content: headersContent });
    }

    const includeProxies = target === "netlify";
    const redirectsContent = generateRedirectsFile(manifest, { includeProxies });
    if (redirectsContent !== undefined) {
      files.push({ path: "_redirects", content: redirectsContent });
    }
  }
  // github-pages: no files

  // Compute gaps from requires
  for (const requirement of manifest.requires) {
    if (capabilities[requirement] === false) {
      gaps.push({
        requirement,
        effect: `The ${target} target cannot serve ${GAP_WHAT[requirement]}.`,
      });
    }
  }

  return { target, capabilities, files, gaps };
}
