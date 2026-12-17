/**
 * Contract tests for the deploy subpath.
 * Verifies types exist, exports are as expected.
 */
import { describe, expect, it } from "vitest";
import {
  DEPLOY_ERROR_CODES,
  DEPLOY_TARGETS,
  type DeployAdapter,
  type DeployCapabilities,
  type DeployConfigFiles,
  type DeployErrorCode,
  type DeployGap,
  type DeployPlan,
  type DeployResult,
  type DeployTarget,
  type GenerateHeadersFile,
  type GenerateRedirectsFile,
  type GenerateGitHubPagesArtifact,
  type ComputeDeployPlan,
  type GitHubPagesArtifact,
  type HostTarget,
} from "../../src/deploy/index.js";
import type { ReleaseManifest } from "../../src/contracts/index.js";

describe("deploy subpath exports", () => {
  it("exports DEPLOY_TARGETS as an array of three targets", () => {
    expect(DEPLOY_TARGETS).toEqual(["github-pages", "cloudflare-pages", "netlify"]);
  });

  it("exports DEPLOY_ERROR_CODES as an array of error codes", () => {
    expect(DEPLOY_ERROR_CODES).toEqual([
      "tool_missing",
      "tool_failed",
      "auth_failed",
      "upload_failed",
      "finalize_failed",
    ]);
  });
});

describe("type exports are usable", () => {
  it("DeployTarget type accepts valid targets", () => {
    const target: DeployTarget = "github-pages";
    expect(DEPLOY_TARGETS.includes(target)).toBe(true);
  });

  it("HostTarget interface is structurally correct", () => {
    const hostTarget: HostTarget = {
      target: "cloudflare-pages",
      projectName: "tenant-a-site",
      branch: "preview",
      basePath: "/",
    };
    expect(hostTarget.target).toBe("cloudflare-pages");
    expect(hostTarget.projectName).toBe("tenant-a-site");
  });

  it("DeployResult type covers success and failure cases", () => {
    const success: DeployResult = {
      ok: true,
      deployId: "abc123",
      url: "https://example.com",
    };
    expect(success.ok).toBe(true);

    const failure: DeployResult = {
      ok: false,
      code: "tool_missing",
      message: "wrangler not found",
    };
    expect(failure.ok).toBe(false);
  });

  it("DeployErrorCode type accepts valid error codes", () => {
    const code: DeployErrorCode = "auth_failed";
    expect(DEPLOY_ERROR_CODES.includes(code)).toBe(true);
  });

  it("DeployCapabilities type matches ReleaseRequirement keys", () => {
    const caps: DeployCapabilities = {
      headers: true,
      redirects: true,
      proxy: false,
      cleanUrls: true,
      notFound: true,
    };
    expect(Object.keys(caps)).toHaveLength(5);
  });

  it("DeployPlan interface is structurally correct", () => {
    const plan: DeployPlan = {
      target: "netlify",
      capabilities: { headers: true, redirects: true, proxy: true, cleanUrls: true, notFound: true },
      files: [{ path: "_headers", content: "/* X-Frame-Options: DENY" }],
      gaps: [],
    };
    expect(plan.target).toBe("netlify");
    expect(plan.files).toHaveLength(1);
  });

  it("DeployGap interface is structurally correct", () => {
    const gap: DeployGap = {
      requirement: "headers",
      effect: "Headers will not be applied",
    };
    expect(gap.requirement).toBe("headers");
  });

  it("DeployConfigFiles interface is structurally correct", () => {
    const file: DeployConfigFiles = {
      path: "_redirects",
      content: "/old /new 301",
    };
    expect(file.path).toBe("_redirects");
    expect(file.content).toContain("/old");
  });

  it("GitHubPagesArtifact interface is structurally correct", () => {
    const artifact: GitHubPagesArtifact = {
      outputDir: "out",
      gaps: [],
      environment: "github-pages",
      permissions: { pages: "write", idToken: "write" },
    };
    expect(artifact.environment).toBe("github-pages");
    expect(artifact.permissions.pages).toBe("write");
  });

  it("DeployAdapter interface requires target, capabilities, and plan method", () => {
    // This is a compile-time check; we verify the interface exists
    const adapter: DeployAdapter = {
      target: "cloudflare-pages",
      capabilities: { headers: true, redirects: true, proxy: false, cleanUrls: true, notFound: true },
      plan: (manifest: ReleaseManifest, hostTarget: HostTarget) => ({
        target: hostTarget.target,
        capabilities: { headers: true, redirects: true, proxy: false, cleanUrls: true, notFound: true },
        files: [],
        gaps: [],
      }),
    };
    expect(typeof adapter.plan).toBe("function");
  });

  it("GenerateHeadersFile function type is correct", () => {
    const fn: GenerateHeadersFile = (_manifest: ReleaseManifest) => undefined;
    expect(typeof fn).toBe("function");
  });

  it("GenerateRedirectsFile function type is correct", () => {
    const fn: GenerateRedirectsFile = (_manifest: ReleaseManifest) => undefined;
    expect(typeof fn).toBe("function");
  });

  it("GenerateGitHubPagesArtifact function type is correct", () => {
    const fn: GenerateGitHubPagesArtifact = (_manifest: ReleaseManifest) => ({
      outputDir: "out",
      gaps: [],
      environment: "github-pages",
      permissions: { pages: "write", idToken: "write" },
    });
    expect(typeof fn).toBe("function");
  });

  it("ComputeDeployPlan function type is correct", () => {
    const fn: ComputeDeployPlan = (_manifest: ReleaseManifest, _hostTarget: HostTarget) => ({
      target: "github-pages",
      capabilities: { headers: false, redirects: false, proxy: false, cleanUrls: true, notFound: true },
      files: [],
      gaps: [],
    });
    expect(typeof fn).toBe("function");
  });
});
