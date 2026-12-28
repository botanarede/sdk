import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const verifier = resolve("scripts/verify-boundaries.mjs");
const defaultEntries: Record<string, string> = {
  "src/core/index.ts": "export {};\n",
  "src/react/index.ts": "export {};\n",
  "src/theme/index.ts": "export {};\n",
  "src/contracts/index.ts": "export {};\n",
  "src/behaviors/index.ts": "export {};\n",
  "src/deploy/index.ts": "export {};\n",
  "src/design/index.ts": "export {};\n",
  "src/react/components/index.ts": "export {};\n",
  "src/operations/index.ts": "export {};\n",
  "src/cli/index.ts": "export {};\n",
  "src/render/index.ts": "export {};\n",
  "src/react/render/index.ts": "export {};\n",
  "src/interactions/index.ts": "export {};\n",
  "src/motion/index.ts": "export {};\n",
  "src/dock/index.ts": "export {};\n",
  "src/forms/index.ts": "export {};\n",
  "src/connectors/index.ts": "export {};\n",
  "src/attestation/index.ts": "export {};\n",
};

async function runFixture(overrides: Record<string, string>) {
  const projectRoot = await mkdtemp(resolve(tmpdir(), "sdk-boundaries-"));
  const files = { ...defaultEntries, ...overrides };

  try {
    await Promise.all(
      Object.entries(files).map(async ([file, contents]) => {
        const path = resolve(projectRoot, file);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, contents);
      }),
    );

    return spawnSync(process.execPath, [verifier, projectRoot], {
      cwd: resolve("."),
      encoding: "utf8",
    });
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
}

describe("public entry dependency boundaries", () => {
  it("accepts an isolated graph where React imports root", async () => {
    const result = await runFixture({
      "src/react/index.ts": 'export { value } from "../core/index.js";\n',
      "src/core/index.ts": "export const value = true;\n",
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Boundary verification passed");
  });

  it("reports the offending chain when root reaches an optional entry", async () => {
    const result = await runFixture({
      "src/core/index.ts": 'export * from "../operations/index.js";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("src/core/index.ts -> src/operations/index.ts");
  });

  it("prevents the root entry from reaching design", async () => {
    const result = await runFixture({
      "src/core/index.ts": 'export * from "../design/index.js";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("src/core/index.ts -> src/design/index.ts");
  });

  it("catches transitive React imports of the operations entry", async () => {
    const result = await runFixture({
      "src/react/index.ts": 'export * from "./bridge.js";\n',
      "src/react/bridge.ts": 'export * from "../operations/index.js";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("src/react/index.ts -> src/react/bridge.ts -> src/operations/index.ts");
  });

  it("reports a direct Firebase SDK import from root", async () => {
    const result = await runFixture({
      "src/core/index.ts": 'import "firebase";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('src/core/index.ts -> import "firebase"');
  });

  it("reports a transitive Firebase SDK subpath import from React", async () => {
    const result = await runFixture({
      "src/react/index.ts": 'export * from "./bridge.js";\n',
      "src/react/bridge.ts": 'import "firebase/firestore";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('src/react/index.ts -> src/react/bridge.ts -> import "firebase/firestore"');
  });

  it("lets a nested entry import its own files without matching the parent entry", async () => {
    const result = await runFixture({
      "src/react/components/index.ts": 'export * from "./helpers.js";\n',
      "src/react/components/helpers.ts": "export const value = true;\n",
    });

    expect(result.status).toBe(0);
  });

  it.each([
    ['"../hooks.js"', "src/react/hooks.ts"],
    ['"@botanarede/sdk/react"', "src/react/index.ts"],
    ['"@botanarede/sdk/theme"', "src/theme/index.ts"],
  ])("prevents components from importing %s", async (specifier, target) => {
    const result = await runFixture({
      "src/react/hooks.ts": "export const value = true;\n",
      "src/react/components/index.ts": `export * from ${specifier};\n`,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`src/react/components/index.ts -> ${target}`);
  });

  it.each([
    ["react/components", "operations"],
    ["operations", "react"],
  ])("prevents %s from importing the %s optional entry", async (entry, forbidden) => {
    const result = await runFixture({
      [`src/${entry}/index.ts`]: `export * from "${"../".repeat(entry.split("/").length)}${forbidden}/index.js";\n`,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`src/${entry}/index.ts -> src/${forbidden}/index.ts`);
  });

  it("reports dependency cycles with their import chain", async () => {
    const result = await runFixture({
      "src/core/index.ts": 'export * from "./cycle.js";\n',
      "src/core/cycle.ts": 'export * from "./index.js";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Dependency cycle: src/core/cycle.ts -> src/core/index.ts -> src/core/cycle.ts");
  });
});

describe("behaviors entry boundary", () => {
  it("accepts behaviours reaching the root registry types and contracts", async () => {
    const result = await runFixture({
      "src/behaviors/index.ts": 'export * from "./handlers.js";\n',
      "src/behaviors/handlers.ts": 'import type { value } from "../registry/index.js";\nexport const handlers = 1;\n',
      "src/registry/index.ts": "export const value = true;\n",
    });
    expect(result.status).toBe(0);
  });

  it("rejects a framework import from behaviours", async () => {
    const result = await runFixture({
      "src/behaviors/index.ts": 'import { useState } from "react";\nexport const value = useState;\n',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("behaviors leaf rule: src/behaviors/index.ts imports react");
  });

  it("rejects a node: built-in from behaviours", async () => {
    const result = await runFixture({
      "src/behaviors/index.ts": 'import { readFileSync } from "node:fs";\nexport const value = readFileSync;\n',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("behaviors leaf rule: src/behaviors/index.ts imports a node: built-in");
  });
});

describe("motion entry boundary", () => {
  it("accepts a type import of the root entry and zod", async () => {
    const result = await runFixture({
      "src/motion/index.ts":
        'import type { Theme } from "../core/index.js";\nimport { z } from "zod";\nexport const value = z;\nexport type T = Theme;\n',
      "src/core/index.ts": "export type Theme = string;\n",
    });
    expect(result.status).toBe(0);
  });

  it("rejects a framework import and a node: built-in from motion", async () => {
    const result = await runFixture({
      "src/motion/index.ts":
        'import { useState } from "react";\nimport { readFileSync } from "node:fs";\nexport const value = [useState, readFileSync];\n',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("motion leaf rule: src/motion/index.ts imports react");
    expect(result.stderr).toContain("motion leaf rule: src/motion/index.ts imports a node: built-in");
  });

  it("rejects motion reaching the render entry", async () => {
    const result = await runFixture({
      "src/motion/index.ts": 'import { value } from "../render/index.js";\nexport { value };\n',
      "src/render/index.ts": "export const value = 1;\n",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("motion entry reaches a forbidden optional entry");
  });
});

describe("API boundary", () => {
  it("rejects SDK source that imports a private package by name", async () => {
    const result = await runFixture({ "src/core/index.ts": 'export * from "@botanarede/example-private";\n' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "SDK source imports a private package: src/core/index.ts -> @botanarede/example-private",
    );
  });

  it("enforces the contracts leaf rule (zod, schema and itself only; no fetch or env)", async () => {
    const result = await runFixture({
      "src/contracts/index.ts":
        'export * from "./port.js";\nexport { z } from "zod";\nexport * from "../schema/index.js";\n',
      "src/schema/index.ts": "export const schema = 1;\n",
      "src/contracts/port.ts":
        'import { resolve } from "../resolution/index.js";\nimport "node:fs";\nexport const url = process.env.API_URL;\nexport const call = () => fetch(url);\nexport { resolve };\n',
      "src/resolution/index.ts": "export const resolve = 1;\n",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("contracts leaf rule: src/contracts/port.ts imports ../resolution/index.js");
    expect(result.stderr).toContain("contracts leaf rule: src/contracts/port.ts imports node:fs");
    expect(result.stderr).toContain("contracts leaf rule: src/contracts/port.ts calls fetch");
    expect(result.stderr).toContain("contracts leaf rule: src/contracts/port.ts reads the environment");
    expect(result.stderr).not.toContain("src/contracts/index.ts imports");
  });
});

describe("render engine boundary", () => {
  it("accepts a type-only import of the fetch client and a data-file fetch in the one allowed browser file", async () => {
    const result = await runFixture({
      "src/client/cms-api-client.ts":
        'export interface CmsApiClient { x: 1 }\nexport const call = () => fetch("/api");\n',
      "src/render/index.ts":
        'import type { CmsApiClient } from "../client/cms-api-client.js";\nexport type Api = CmsApiClient;\n',
      "src/render/browser/data-file.ts":
        'export const read = () => fetch("/_cms/data/x.json", { credentials: "omit" });\n',
    });
    expect(result.status, result.stderr).toBe(0);
  });

  it("rejects an engine that reaches the fetch client, a port, a node: built-in or the environment", async () => {
    const result = await runFixture({
      "src/client/cms-api-client.ts": 'export const call = () => fetch("/api");\n',
      "src/contracts/ports/index.ts": "export const port = 1;\n",
      "src/render/a.ts":
        'export { call } from "../client/cms-api-client.js";\nexport { port } from "../contracts/ports/index.js";\n',
      "src/render/b.ts": 'import { readFileSync } from "node:fs";\nexport const env = process.env.X ?? readFileSync;\n',
      "src/render/index.ts": 'export * from "./a.js";\nexport * from "./b.js";\n',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "render engine reaches a forbidden module: src/render/index.ts -> src/render/a.ts -> src/client/cms-api-client.ts",
    );
    expect(result.stderr).toContain("src/render/a.ts -> src/contracts/ports/index.ts");
    expect(result.stderr).toContain("render engine rule: src/render/b.ts imports a node: built-in");
    expect(result.stderr).toContain("render engine rule: src/render/b.ts reads the environment");
  });

  it("rejects fetch in the engine and in any browser file other than the data-file reader", async () => {
    const result = await runFixture({
      "src/render/index.ts": 'export const load = () => fetch("/x");\n',
      "src/render/browser/runtime.ts": 'export const load = () => fetch("/api/tables/get-items");\n',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("render engine rule: src/render/index.ts uses fetch");
    expect(result.stderr).toContain("render engine rule: src/render/browser/runtime.ts uses fetch");
  });

  it("applies the same rules to the React engine and keeps the neutral helpers framework-free", async () => {
    const result = await runFixture({
      "src/react/index.ts": 'export * from "./render/index.js";\n',
      "src/react/render/index.ts": 'export const load = () => fetch("/x");\n',
      "src/react/render/browser/runtime.ts": 'export const load = () => fetch("/api/tables/get-items");\n',
      "src/render/index.ts": 'import "react";\n',
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("render engine rule: src/react/render/index.ts uses fetch");
    expect(result.stderr).toContain("render engine rule: src/react/render/browser/runtime.ts uses fetch");
    expect(result.stderr).toContain("react entry reaches a forbidden optional entry");
    expect(result.stderr).toContain("imported outside the react adapter: src/render/index.ts");
  });

  it("rejects another entry that reaches the render engine", async () => {
    const result = await runFixture({ "src/core/index.ts": 'export * from "../render/index.js";\n' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("root entry reaches a forbidden optional entry");
  });
});

describe("design entry boundary", () => {
  it("allows zod, schema and registry imports", async () => {
    const result = await runFixture({
      "src/design/index.ts":
        'import { z } from "zod";\nimport { token } from "../schema/token.js";\nimport { contract } from "../registry/contract.js";\nexport const value = [z, token, contract];\n',
      "src/schema/token.ts": 'export const token = "bg";\n',
      "src/registry/contract.ts": "export const contract = true;\n",
    });

    expect(result.status).toBe(0);
  });

  it("rejects fetch, node built-ins, environment reads and optional entries", async () => {
    const result = await runFixture({
      "src/design/index.ts":
        'import { readFileSync } from "node:fs";\nimport "../connectors/index.js";\nconst key = process.env.KEY;\nexport const load = () => fetch("/design");\nexport const value = [readFileSync, key];\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("design leaf rule: src/design/index.ts calls fetch");
    expect(result.stderr).toContain("design leaf rule: src/design/index.ts imports a node: built-in");
    expect(result.stderr).toContain("design leaf rule: src/design/index.ts reads the environment");
    expect(result.stderr).toContain("design entry reaches a forbidden optional entry");
  });
});

describe("agent tools entry boundary", () => {
  it("allows zod and its own files", async () => {
    const result = await runFixture({
      "src/agent-tools/index.ts":
        'import { z } from "zod";\nimport { a } from "./a.js";\nexport const value = [z, a];\n',
      "src/agent-tools/a.ts": "export const a = 1;\n",
    });

    expect(result.status).toBe(0);
  });

  it("rejects another entry, fetch, node built-ins and environment reads", async () => {
    const result = await runFixture({
      "src/agent-tools/index.ts":
        'import "../design/index.js";\nimport "node:fs";\nconst key = process.env.KEY;\nexport const load = () => fetch("/tools");\nexport const value = key;\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("agent tools leaf rule: src/agent-tools/index.ts imports ../design/index.js");
    expect(result.stderr).toContain("agent tools leaf rule: src/agent-tools/index.ts calls fetch");
    expect(result.stderr).toContain("agent tools leaf rule: src/agent-tools/index.ts imports a node: built-in");
    expect(result.stderr).toContain("agent tools leaf rule: src/agent-tools/index.ts reads the environment");
  });

  it("rejects another entry importing it", async () => {
    const result = await runFixture({
      "src/design/index.ts": 'export * from "@botanarede/sdk/agent-tools";\n',
      "src/agent-tools/index.ts": "export {};\n",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("agent tools leaf rule: src/design/index.ts imports the entry");
  });
});

describe("text entry boundary", () => {
  it("rejects imports outside the leaf, fetch and environment reads", async () => {
    const result = await runFixture({
      "src/text/index.ts":
        'import { token } from "../schema/token.js";\nconst key = process.env.KEY;\nexport const load = () => fetch("/text");\nexport const value = [token, key];\n',
      "src/schema/token.ts": 'export const token = "bg";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("text leaf rule: src/text/index.ts imports ../schema/token.js");
    expect(result.stderr).toContain("text leaf rule: src/text/index.ts calls fetch");
    expect(result.stderr).toContain("text leaf rule: src/text/index.ts reads the environment");
  });
});

describe("framework adapters", () => {
  it("rejects a framework module imported outside its adapter", async () => {
    const result = await runFixture({
      "src/core/index.ts": 'import "react";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("src/core/index.ts");
  });

  it("accepts a framework module imported inside its adapter", async () => {
    const result = await runFixture({
      "src/react/index.ts": 'import "react";\n',
    });

    expect(result.status).toBe(0);
  });

  it("rejects framework-neutral code importing an adapter directory", async () => {
    const result = await runFixture({
      "src/theme/index.ts": 'import "../react/index.js";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Framework-neutral file imports the react adapter");
  });

  it("rejects one adapter importing another adapter's framework module", async () => {
    const result = await runFixture({
      "src/react/index.ts": 'import "vue";\n',
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("imported outside the vue adapter");
  });
});

describe("attestation leaf rule", () => {
  it("accepts a dynamic firebase import in the App Check adapter", async () => {
    const result = await runFixture({
      "src/attestation/app-check/index.ts": 'export const load = () => import("firebase/app-check");\n',
    });

    expect(result.status).toBe(0);
  });

  it.each([
    ["src/attestation/app-check/index.ts", 'import "firebase/app";\n'],
    ["src/attestation/app-check/index.ts", 'export const load = () => import("firebase/auth");\n'],
    ["src/attestation/index.ts", 'export const load = () => import("firebase/app");\n'],
    ["src/attestation/index.ts", 'export const call = () => fetch("/x");\n'],
  ])("rejects %s with %s", async (file, source) => {
    const result = await runFixture({ [file]: source });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("attestation");
  });
});
