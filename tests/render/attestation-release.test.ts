/**
 * The release side of attestation: the payload field, the refused configuration, the lazily loaded chunk and the
 * built files (run after `pnpm build`). Synthetic data only.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../../src/render/hash.js";
import { renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { scanImplementationSignatures } from "../../scripts/verify-package.mjs";
import { ENGINE, inputFor } from "./render-helpers.js";

const attestation = {
  provider: "app-check" as const,
  siteKey: ["site", "key"].join("-"),
  apiKey: ["api", "key"].join("-"),
  projectId: "proj-a1",
  appId: "app-a1",
};

function html(input: RenderInput): string {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new TextDecoder().decode(result.files.find((file) => file.path === "/index.html")!.content);
}

const payload = (page: string) => JSON.parse(/id="__cms_data">(.*?)<\/script>/s.exec(page)![1]!) as object;

describe("attestation in a release", () => {
  it("writes the configuration into the page payload only when given", () => {
    expect(payload(html(inputFor("tenant-a", { attestation })))).toMatchObject({ attestation });
    expect(payload(html(inputFor("tenant-a")))).not.toHaveProperty("attestation");
  });

  it.each([
    ["partial", { provider: "app-check", siteKey: "s" }],
    ["unknown provider", { ...attestation, provider: "other" }],
    ["extra key", { ...attestation, debugToken: "x" }],
  ])("refuses a %s configuration without printing a value", (_name, config) => {
    const result = renderRelease(inputFor("tenant-a", { attestation: config as never }));

    expect(result).toEqual({
      ok: false,
      problems: [{ code: "invalid_attestation", message: "attestation is not a supported provider configuration" }],
    });
  });

  it("ships a hashed engine chunk as immutable and refuses a tampered one", () => {
    const content = new TextEncoder().encode("/* chunk */\n");
    const chunk = {
      path: `/_cms/static/app-check.${sha256Hex(content).slice(0, 16)}.js`,
      content,
      type: "text/javascript; charset=utf-8",
    };
    const engine = { version: "x", files: [...ENGINE.files, chunk] };
    const result = renderRelease(inputFor("tenant-a", { engine }));

    expect(result.ok && result.files.find((file) => file.path === chunk.path)?.cache).toBe("immutable");
    const tampered = { ...chunk, content: new TextEncoder().encode("evil") };
    expect(
      renderRelease(inputFor("tenant-a", { engine: { version: "x", files: [...ENGINE.files, tampered] } })),
    ).toMatchObject({ ok: false, problems: [{ code: "missing_engine_asset" }] });
  });

  it("builds no file with a top-level firebase import, and keeps firebase out of the runtime", () => {
    const dist = join(__dirname, "..", "..", "dist");
    const files = (readdirSync(dist, { recursive: true }) as string[]).filter((name) => /\.(?:m?js|d\.ts)$/.test(name));
    const read = (name: string) => readFileSync(join(dist, name), "utf8");
    const topLevel = /(?:\bfrom\s*|^\s*import\s*)["']firebase(?:\/[^"']*)?["']/m;

    expect(files.filter((name) => topLevel.test(read(name)))).toEqual([]);
    const runtime = files.find((name) => /render\/runtime\/runtime\./.test(name))!;
    const chunk = files.find((name) => /render\/runtime\/app-check\./.test(name))!;
    expect(read(runtime)).not.toContain("firebaseappcheck");
    expect(read(runtime)).toContain(chunk.split("/").at(-1));
    expect(read(chunk)).toContain("firebaseappcheck");
  });

  it("expects the dynamic firebase import in the App Check module only", () => {
    const adapter = "dist/attestation/app-check/index.mjs";
    const hit = [`${adapter}: implementation signature (provider SDK import)`];

    expect(scanImplementationSignatures(adapter, 'await import("firebase/app")')).toEqual([]);
    expect(scanImplementationSignatures(adapter, 'import { initializeApp } from "firebase/app";')).toEqual(hit);
    expect(scanImplementationSignatures("dist/index.mjs", 'await import("firebase/app")')).toEqual([
      "dist/index.mjs: implementation signature (provider SDK import)",
    ]);
  });
});
