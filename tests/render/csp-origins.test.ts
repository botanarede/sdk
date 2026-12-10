/**
 * Story 22.5 B3: the CSP origins are an engine input. The platform supplies them; without the field the security
 * header set lists no third-party origin; malformed entries are a `RenderProblem`. Synthetic data only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderPage, renderRelease, type CspOrigins } from "../../src/render/index.js";
import { CSP_ORIGINS_300A07E, inputFor } from "./render-helpers.js";

function csp(cspOrigins?: CspOrigins): string {
  const result = renderRelease(inputFor("tenant-a", cspOrigins === undefined ? {} : { cspOrigins }));
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.manifest.headerSets.security!["Content-Security-Policy"]!;
}

function directive(policy: string, name: string): string {
  return policy.split("; ").find((part) => part.startsWith(`${name} `))!;
}

describe("CSP origins as an engine input (Story 22.5 B3)", () => {
  it("with the 300a07e list the header equals the one the engine hard-coded, byte for byte", () => {
    const policy = csp(CSP_ORIGINS_300A07E);
    const result = renderRelease(inputFor("tenant-a"));
    if (!result.ok) throw new Error("render failed");
    const hash = result.manifest.inlineScriptHashes[0];
    expect(policy).toBe(
      [
        "default-src 'self'",
        `script-src 'self' '${hash}' https://www.googletagmanager.com https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://content-firebaseappcheck.googleapis.com https://www.google.com/recaptcha/",
        "frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/",
        "frame-ancestors 'none'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; "),
    );
  });

  it("no list, no third-party origin", () => {
    const policy = csp();
    expect(policy).not.toMatch(/https:\/\//);
    expect(directive(policy, "script-src")).toMatch(/^script-src 'self' '[^']+'$/);
    expect(directive(policy, "connect-src")).toBe("connect-src 'self'");
    expect(directive(policy, "frame-src")).toBe("frame-src 'none'");
    expect(csp({})).toBe(policy);
  });

  it("lists exactly the given origins, in the given order, after 'self' and the inline-script hashes", () => {
    const policy = csp({
      script: ["https://b.example.test", "https://a.example.test/path/"],
      connect: ["https://*.example.test", "https://api.example.test:8443"],
      frame: ["https://frame.example.test/embed/"],
    });
    expect(directive(policy, "script-src")).toMatch(
      /^script-src 'self' '[^']+' https:\/\/b\.example\.test https:\/\/a\.example\.test\/path\/$/,
    );
    expect(directive(policy, "connect-src")).toBe(
      "connect-src 'self' https://*.example.test https://api.example.test:8443",
    );
    expect(directive(policy, "frame-src")).toBe("frame-src https://frame.example.test/embed/");
  });

  it.each([
    ["http://a.example.test"],
    ["https://*"],
    ["https://*.*.example.test"],
    ["https://a.*.example.test"],
    ["*"],
    ["'self'"],
    ["'unsafe-inline'"],
    ["https://a.example.test; script-src *"],
    ["https://a.example.test https://b.example.test"],
    ["https://a.example.test,https://b.example.test"],
    ["https://A.example.test"],
    ["https://localhost"],
    ["https://a.example.test/?q=1"],
    ["data:"],
    [""],
  ])("refuses %j with invalid_csp_origin and renders nothing", (entry) => {
    for (const key of ["script", "connect", "frame"] as const) {
      const input = inputFor("tenant-a", { cspOrigins: { [key]: [entry] } });
      const result = renderRelease(input);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.problems).toEqual([
        { code: "invalid_csp_origin", message: `cspOrigins.${key}[0] is not an https origin or prefix` },
      ]);
      expect(renderPage(input, "/")).toMatchObject({ ok: false, problems: [{ code: "invalid_csp_origin" }] });
    }
  });

  it("refuses a malformed shape", () => {
    const bad = [null, [], "https://a.example.test", { script: "https://a.example.test" }, { style: [] }];
    for (const cspOrigins of bad) {
      const result = renderRelease(inputFor("tenant-a", { cspOrigins: cspOrigins as unknown as CspOrigins }));
      expect(result).toMatchObject({ ok: false, problems: [{ code: "invalid_csp_origin" }] });
    }
  });

  it("the engine source names no CSP provider origin", () => {
    const source = readFileSync(join(__dirname, "..", "..", "src", "render", "render-release.ts"), "utf8");
    expect(source).not.toMatch(/["'`]https:\/\//);
    for (const origin of new Set(Object.values(CSP_ORIGINS_300A07E).flat())) expect(source).not.toContain(origin);
  });
});
