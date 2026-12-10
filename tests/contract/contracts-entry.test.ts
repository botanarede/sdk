/**
 * The `./contracts` entry holds only what a site, the browser runtime, the CLI or a third-party client consumes.
 * Platform-only contracts (server and auth shapes, the legacy user model, user-admin errors, the endpoint URL check,
 * the provider ports and the platform release, data-release and preview endpoints) live in the private platform.
 */
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { RENDER_PROBLEM_CODES, TENANT_ROLES, type Membership } from "../../src/contracts/index.js";

const ENTRY = join(__dirname, "..", "..", "src", "contracts", "index.ts");

/** Every name the entry exports, types included, as the compiler sees it. */
function exportedNames(): Set<string> {
  const program = ts.createProgram([ENTRY], {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    noEmit: true,
    skipLibCheck: true,
  });
  const checker = program.getTypeChecker();
  const module = checker.getSymbolAtLocation(program.getSourceFile(ENTRY)!)!;
  return new Set(checker.getExportsOfModule(module).map((symbol) => symbol.getName()));
}

const REMOVED = [
  // server and handler shapes
  "AdminHandlers",
  "HandlerFn",
  "PublicHandlers",
  "RouteContext",
  "RouteParams",
  "ServerErrorBody",
  "ServerHandlers",
  "ServerLogger",
  "ServerRequest",
  "ServerResponse",
  "UserAdminHandlers",
  // auth shapes and the legacy user model
  "AuthDenialCode",
  "AuthGuardConfig",
  "AuthGuardFailure",
  "AuthGuardResult",
  "AuthGuardSuccess",
  "AuthenticatedPrincipal",
  "CreateUserInput",
  "USER_ROLES",
  "UserMetadata",
  "UserRecord",
  "UserRepository",
  "UserRole",
  "VerifyAppCheckFn",
  "VerifyAuthFn",
  // user-admin error and endpoint URL check
  "UserAdminError",
  "UserAdminErrorCode",
  "UserAdminOperation",
  "endpointUrlProblem",
  // provider ports
  "BrowserKeyOperation",
  "BrowserKeyPort",
  "BrowserKeyRestrictions",
  "CertState",
  "ConfigProviderError",
  "ConfigProviderErrorKind",
  "ConfigProviderService",
  "DnsRecordChange",
  "HostState",
  "HostingDomain",
  "HostingDomainsPort",
  "HostingOperation",
  "HostingProviderError",
  "HostingProviderErrorKind",
  "IdentityConfigPort",
  "OwnershipState",
  "RecaptchaKeyPort",
  "RecaptchaWebSettings",
  // platform release, data-release and preview endpoints
  "CreatePreviewRequest",
  "CreatePreviewRequestSchema",
  "CreatePreviewResponse",
  "CreatePreviewResponseSchema",
  "CreateReleaseRequest",
  "CreateReleaseRequestSchema",
  "CreateReleaseResponse",
  "CreateReleaseResponseSchema",
  "DATA_RELEASE_ERROR_CODES",
  "DataReleaseErrorCode",
  "DataReleaseLatestResponse",
  "DataReleaseLatestResponseSchema",
  "DataReleaseRequest",
  "DataReleaseRequestSchema",
  "DataReleaseResponse",
  "DataReleaseResponseSchema",
  "DeletePreviewResponse",
  "DeletePreviewResponseSchema",
  "LiveReleaseResponse",
  "LiveReleaseResponseSchema",
  "PREVIEW_CHANNEL_ID",
  "PREVIEW_CHANNEL_PREFIX",
  "PREVIEW_ERROR_CODES",
  "PREVIEW_TTL_DEFAULT_SECONDS",
  "PREVIEW_TTL_MAX_SECONDS",
  "PREVIEW_TTL_MIN_SECONDS",
  "PreviewChannel",
  "PreviewChannelSchema",
  "PreviewChannelsResponse",
  "PreviewChannelsResponseSchema",
  "PreviewDataReleaseRequest",
  "PreviewDataReleaseRequestSchema",
  "PreviewDataReleaseResponse",
  "PreviewDataReleaseResponseSchema",
  "PreviewErrorCode",
  "PublishReleaseRequest",
  "PublishReleaseRequestSchema",
  "PublishReleaseResponse",
  "PublishReleaseResponseSchema",
  "RELEASE_ERROR_CODES",
  "ReleaseErrorCode",
  "ReleaseErrorResponse",
  "ReleaseErrorResponseSchema",
  "ReleasePlan",
  "ReleasePlanSchema",
  "RollbackReleaseRequest",
  "RollbackReleaseRequestSchema",
  "RollbackReleaseResponse",
  "RollbackReleaseResponseSchema",
  "StaleReleaseRow",
  "StaleReleaseRowSchema",
  "StaleReleasesResponse",
  "StaleReleasesResponseSchema",
];

describe("contracts entry", () => {
  it("does not export the platform-only contracts", () => {
    const names = exportedNames();
    expect(REMOVED.filter((name) => names.has(name))).toEqual([]);
  });

  it("keeps the principal type, the tenancy roles and the render contracts", () => {
    const names = exportedNames();
    for (const name of [
      "Principal",
      "HumanPrincipal",
      "principalId",
      "TenantRole",
      "TENANT_ROLES",
      "Membership",
      "ReleaseManifestSchema",
      "RENDER_PROBLEM_CODES",
      "PUBLISH_ERROR_CODES",
      "ApiHeaderNames",
    ])
      expect(names.has(name), name).toBe(true);
    expect(RENDER_PROBLEM_CODES).toContain("engine_react_mismatch");
  });

  it("tenancy shapes are contracts", () => {
    const membership: Membership = {
      userId: "u",
      tenantId: "t",
      role: "editor",
      createdAt: "2026-12-09T10:00:00.000Z",
    };
    expect(TENANT_ROLES).toContain(membership.role);
    expect(Object.isFrozen(TENANT_ROLES)).toBe(true);
  });
});
