/**
 * Negative case tests proving each boundary violation fails when attempted.
 * These tests verify that the gate scripts will catch violations.
 */
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const verifyBoundaries = resolve("scripts/verify-boundaries.mjs");

// Default entries for a minimal SDK structure
const defaultEntries: Record<string, string> = {
  "src/core/index.ts": "export {};\n",
  "src/react/index.ts": "export {};\n",
  "src/theme/index.ts": "export {};\n",
  "src/contracts/index.ts": "export {};\n",
  "src/behaviors/index.ts": "export {};\n",
  "src/react/components/index.ts": "export {};\n",
  "src/operations/index.ts": "export {};\n",
  "src/cli/index.ts": "export {};\n",
  "src/render/index.ts": "export {};\n",
  "src/react/render/index.ts": "export {};\n",
  "src/deploy/index.ts": "export {};\n",
  "src/design/index.ts": "export {};\n",
  "src/interactions/index.ts": "export {};\n",
  "src/motion/index.ts": "export {};\n",
  "src/dock/index.ts": "export {};\n",
  "src/forms/index.ts": "export {};\n",
  "src/connectors/index.ts": "export {};\n",
  "src/attestation/index.ts": "export {};\n",
};

async function runBoundaryFixture(overrides: Record<string, string>) {
  const projectRoot = await mkdtemp(resolve(tmpdir(), "sdk-deploy-boundaries-"));

  // The boundary verifier needs ENTRY_PATHS to include deploy
  // We test against the actual verifier, which after our changes should include deploy
  const files = { ...defaultEntries, ...overrides };

  try {
    await Promise.all(
      Object.entries(files).map(async ([file, contents]) => {
        const path = resolve(projectRoot, file);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, contents);
      }),
    );

    return spawnSync(process.execPath, [verifyBoundaries, projectRoot], {
      cwd: resolve("."),
      encoding: "utf8",
    });
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
}

describe("deploy boundary negative cases", () => {
  describe("deploy imported from another entry", () => {
    it("rejects root importing deploy", async () => {
      const result = await runBoundaryFixture({
        "src/core/index.ts": 'export * from "../deploy/index.js";\n',
      });
      // After wiring, this should fail because root cannot import deploy
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/core/index.ts");
      expect(result.stderr).toContain("src/deploy/index.ts");
    });

    it("rejects contracts importing deploy", async () => {
      const result = await runBoundaryFixture({
        "src/contracts/index.ts": 'export * from "../deploy/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/contracts/index.ts");
    });

    it("rejects react importing deploy", async () => {
      const result = await runBoundaryFixture({
        "src/react/index.ts": 'export * from "../deploy/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/react/index.ts");
    });

    it("rejects theme importing deploy", async () => {
      const result = await runBoundaryFixture({
        "src/theme/index.ts": 'export * from "../deploy/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/theme/index.ts");
    });

    it("rejects components importing deploy", async () => {
      const result = await runBoundaryFixture({
        "src/react/components/index.ts": 'export * from "../../deploy/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/react/components/index.ts");
    });

    it("rejects operations importing deploy", async () => {
      const result = await runBoundaryFixture({
        "src/operations/index.ts": 'export * from "../deploy/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/operations/index.ts");
    });

    it("rejects cli importing deploy statically", async () => {
      // Note: CLI may use dynamic import, but static import should be forbidden
      const result = await runBoundaryFixture({
        "src/cli/index.ts": 'export * from "../deploy/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/cli/index.ts");
    });

    it("rejects render importing deploy", async () => {
      const result = await runBoundaryFixture({
        "src/render/index.ts": 'export * from "../deploy/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/render/index.ts");
    });
  });

  describe("deploy importing anything but contracts", () => {
    it("rejects deploy importing root", async () => {
      const result = await runBoundaryFixture({
        "src/deploy/index.ts": 'export * from "../core/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/deploy/index.ts");
    });

    it("rejects deploy importing react", async () => {
      const result = await runBoundaryFixture({
        "src/deploy/index.ts": 'export * from "../react/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/deploy/index.ts");
    });

    it("rejects deploy importing theme", async () => {
      const result = await runBoundaryFixture({
        "src/deploy/index.ts": 'export * from "../theme/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/deploy/index.ts");
    });

    it("rejects deploy importing components", async () => {
      const result = await runBoundaryFixture({
        "src/deploy/index.ts": 'export * from "../react/components/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/deploy/index.ts");
    });

    it("rejects deploy importing operations", async () => {
      const result = await runBoundaryFixture({
        "src/deploy/index.ts": 'export * from "../operations/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/deploy/index.ts");
    });

    it("rejects deploy importing cli", async () => {
      const result = await runBoundaryFixture({
        "src/deploy/index.ts": 'export * from "../cli/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/deploy/index.ts");
    });

    it("rejects deploy importing render", async () => {
      const result = await runBoundaryFixture({
        "src/deploy/index.ts": 'export * from "../render/index.js";\n',
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("src/deploy/index.ts");
    });

    it("accepts deploy importing contracts", async () => {
      const result = await runBoundaryFixture({
        "src/deploy/index.ts": 'export type { ReleaseManifest } from "../contracts/index.js";\n',
        "src/contracts/index.ts": "export interface ReleaseManifest { schema: number }\n",
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("Boundary verification passed");
    });
  });
});

describe("verify-package signature scans for deploy", () => {
  // These tests use the actual scanImplementationSignatures and checkPackedPaths
  // functions from verify-package.mjs to prove the negative cases

  it("rejects process spawn in dist/deploy", async () => {
    // Import the functions directly
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    const errors = scanImplementationSignatures(
      "dist/deploy/index.mjs",
      'import { spawn } from "node:child_process";\nconst p = spawn("wrangler", ["deploy"]);',
    );

    // deploy is NOT allowed to use child_process; only operations and cli are
    expect(errors).toContain("dist/deploy/index.mjs: implementation signature (process spawn outside local tooling)");
  });

  it("rejects process spawn in dist/render", async () => {
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    const errors = scanImplementationSignatures(
      "dist/render/index.mjs",
      'import { spawn } from "node:child_process";\nconst p = spawn("ls");',
    );

    expect(errors).toContain("dist/render/index.mjs: implementation signature (process spawn outside local tooling)");
  });

  it("rejects process spawn in dist/contracts", async () => {
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    const errors = scanImplementationSignatures(
      "dist/contracts/index.mjs",
      'import { spawn } from "node:child_process";\nconst p = spawn("ls");',
    );

    expect(errors).toContain(
      "dist/contracts/index.mjs: implementation signature (process spawn outside local tooling)",
    );
  });

  it("rejects environment reads in dist/deploy", async () => {
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    const errors = scanImplementationSignatures(
      "dist/deploy/index.mjs",
      "const token = process.env.CLOUDFLARE_API_TOKEN;",
    );

    expect(errors).toContain("dist/deploy/index.mjs: implementation signature (environment read)");
  });

  it("allows environment reads in dist/operations process executor", async () => {
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    // The node-process-executor is explicitly allowed to pass through environment
    const errors = scanImplementationSignatures(
      "dist/operations/adapters/node-process-executor.mjs",
      "const env = { ...process.env, ...options.env };",
    );

    expect(errors).toEqual([]);
  });

  it("rejects network calls (fetch) in deploy source", async () => {
    // Deploy has the same leaf rule as contracts: no fetch, no node:, no env read
    const result = await runBoundaryFixture({
      "src/deploy/index.ts": 'export const call = () => fetch("/api");\n',
    });
    // Deploy leaf rule catches fetch
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("deploy leaf rule");
    expect(result.stderr).toContain("calls fetch");
  });

  it("rejects unlisted dist/deploy file in pack allow-list", async () => {
    const { checkPackedPaths } = await import("../../scripts/verify-package.mjs");

    const paths = new Set([
      "package.json",
      "dist/index.mjs",
      "dist/deploy/index.mjs",
      "dist/deploy/index.d.ts",
      "dist/deploy/extra.mjs", // This should not be allowed
    ]);

    const errors = checkPackedPaths(paths);

    // After wiring, only dist/deploy/index.mjs and dist/deploy/index.d.ts are allowed
    // Any other file like extra.mjs should fail
    expect(errors.some((e) => e.includes("dist/deploy/extra.mjs"))).toBe(true);
  });
});

describe("deploy isolation from platform", () => {
  it("rejects firebase-admin import in deploy", async () => {
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    const errors = scanImplementationSignatures("dist/deploy/index.mjs", 'import "firebase-admin/app";');

    expect(errors).toContain("dist/deploy/index.mjs: implementation signature (provider SDK import)");
  });

  it("rejects @google-cloud/storage import in deploy", async () => {
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    const errors = scanImplementationSignatures("dist/deploy/index.mjs", 'import "@google-cloud/storage";');

    expect(errors).toContain("dist/deploy/index.mjs: implementation signature (provider SDK import)");
  });

  it("rejects private package import in deploy", async () => {
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    const errors = scanImplementationSignatures(
      "dist/deploy/index.mjs",
      'import { something } from "@botanarede/private-example";',
    );

    expect(errors).toContain("dist/deploy/index.mjs: implementation signature (private package import)");
  });

  it("allows @botanarede/sdk imports in deploy", async () => {
    const { scanImplementationSignatures } = await import("../../scripts/verify-package.mjs");

    const errors = scanImplementationSignatures(
      "dist/deploy/index.mjs",
      'import "@botanarede/sdk";\nimport "@botanarede/sdk/contracts";',
    );

    expect(errors).toEqual([]);
  });
});
