import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  checkPackedPaths,
  inspectPackedFile,
  installedPackageRoot,
  PACKAGE_FILES,
  parsePackageDenylist,
  scanImplementationSignatures,
} from "../scripts/verify-package.mjs";

const manifest = {
  name: "@botanarede/sdk",
  peerDependencies: { zod: "^4.0.0" },
  devDependencies: { "firebase-admin": "13.6.0", "build-only": "1.0.0" },
};
const paths = new Set(["dist/index.mjs", "dist/index.d.ts", "dist/chunk.mjs", "dist/chunk.d.ts"]);

describe("packed file verification", () => {
  it("accepts declared peers, installed artifact references and Node builtins", () => {
    expect(
      inspectPackedFile("dist/index.mjs", 'import "zod"; import "node:fs"; import("./chunk.mjs");', manifest, paths),
    ).toEqual([]);
    expect(inspectPackedFile("dist/index.d.ts", 'export type T = import("./chunk.js").T;', manifest, paths)).toEqual(
      [],
    );
  });

  it.each([
    'import type { Bucket } from "@google-cloud/storage";',
    'export type T = import("firebase-admin/storage").Storage;',
    'import("build-only");',
    'require("build-only");',
  ])("rejects direct dependencies missing from the public manifest: %s", (source) => {
    expect(inspectPackedFile("dist/index.d.ts", source, manifest, paths)).toEqual([
      "dist/index.d.ts: undeclared or forbidden external import",
    ]);
  });

  it("rejects bundled dependency markers and broken relative imports", () => {
    expect(
      inspectPackedFile(
        "dist/index.mjs",
        '//#region node_modules/provider/index.js\nimport "../private.mjs";',
        manifest,
        paths,
      ),
    ).toEqual([
      "dist/index.mjs: bundled third-party dependency region",
      "dist/index.mjs: unresolved internal artifact import",
    ]);
  });

  it("scans built content and redacts a denylisted filename", () => {
    const serviceAccount = '{"type":\n"service' + '_account"}';
    expect(
      inspectPackedFile("dist/synthetic-marker.mjs", serviceAccount, manifest, paths, ["synthetic-marker"]),
    ).toEqual([
      "[redacted path]: contains a denylisted identifier",
      "[redacted path]: credential pattern (service account JSON)",
    ]);
  });
});

describe("pack allow-list and implementation signatures", () => {
  const allowed = [
    "package.json",
    "dist/index.mjs",
    "dist/index.d.ts",
    "dist/build-site-AbC123.mjs",
    "dist/contracts/index.mjs",
    "dist/contracts/index.d.ts",
    "dist/design/index.mjs",
    "dist/design/index.d.ts",
    "dist/agent-tools/index.mjs",
    "dist/agent-tools/index.d.ts",
    "dist/text/index.mjs",
    "dist/text/index.d.ts",
    "dist/behaviors/index.mjs",
    "dist/behaviors/index.d.ts",
    "dist/react/index.mjs",
    "dist/react/components/index.d.ts",
    "dist/theme/index.mjs",
    "dist/connectors/index.mjs",
    "dist/connectors/index.d.ts",
    "dist/connectors/testing/index.mjs",
    "dist/connectors/testing/index.d.ts",
    "dist/dock/index.mjs",
    "dist/dock/index.d.ts",
    "dist/react/dock/index.mjs",
    "dist/react/dock/index.d.ts",
    "dist/operations/index.mjs",
    "dist/operations/adapters/node-filesystem.mjs",
    "dist/operations/adapters/node-process-executor.d.ts",
    "dist/cli/scaffold.mjs",
    "dist/cli/bin/botanarede.mjs",
    "dist/templates/hello-world.json",
  ];

  it("keeps the manifest files list equal to the allow-list the verifier enforces", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { files: string[]; private?: boolean };
    expect(pkg.files).toEqual(PACKAGE_FILES);
    expect(pkg.private).toBeUndefined();
  });

  it("packs nothing of the workshop app", () => {
    const [pack] = JSON.parse(
      execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { encoding: "utf8" }),
    ) as [{ files: { path: string }[] }];
    expect(pack.files.length).toBeGreaterThan(0);
    expect(pack.files.filter((file) => /storybook/i.test(file.path))).toEqual([]);
    expect(checkPackedPaths(new Set(["storybook/package.json"]))).toEqual([
      "storybook/package.json: not in the pack allow-list",
    ]);
    // `npm pack` takes longer than the default timeout when the whole suite runs.
  }, 60_000);

  it("accepts the public entry, contract, operations, CLI and template paths", () => {
    expect(checkPackedPaths(new Set(allowed))).toEqual([]);
  });

  it("fails when an implementation file is added back to the tarball (negative test)", () => {
    expect(
      checkPackedPaths(
        new Set([...allowed, "dist/server/index.mjs", "dist/firebase/index.d.ts", "dist/operations/deploy-site.mjs"]),
      ),
    ).toEqual([
      "dist/firebase/index.d.ts: API implementation entry in the tarball",
      "dist/operations/deploy-site.mjs: not in the pack allow-list",
      "dist/server/index.mjs: API implementation entry in the tarball",
    ]);
  });

  it("flags implementation signatures inside an allowed path", () => {
    expect(
      scanImplementationSignatures(
        "dist/index.mjs",
        'const argv = ["deploy", "--only", "hosting"]; const k = process.env.KEY;',
      ),
    ).toEqual([
      "dist/index.mjs: implementation signature (host deploy command)",
      "dist/index.mjs: implementation signature (environment read)",
    ]);
    expect(
      scanImplementationSignatures(
        "dist/contracts/index.mjs",
        'import "firebase-admin/app"; import "node:child_process";',
      ),
    ).toEqual([
      "dist/contracts/index.mjs: implementation signature (provider SDK import)",
      "dist/contracts/index.mjs: implementation signature (process spawn outside local tooling)",
    ]);
  });

  it("flags a private package specifier in any packed file, the CLI bin included", () => {
    expect(
      scanImplementationSignatures(
        "dist/cli/bin/botanarede.mjs",
        'const { deploy } = await import("@botanarede/example-private");',
      ),
    ).toEqual(["dist/cli/bin/botanarede.mjs: implementation signature (private package import)"]);
    expect(scanImplementationSignatures("dist/index.mjs", 'import "@botanarede/sdk-extras/x";')).toEqual([
      "dist/index.mjs: implementation signature (private package import)",
    ]);
    expect(
      scanImplementationSignatures("dist/index.mjs", 'import "@botanarede/sdk"; import "@botanarede/sdk/contracts";'),
    ).toEqual([]);
    expect(
      scanImplementationSignatures(
        "dist/index.d.ts",
        "/** Lives in the private `@botanarede/example-platform` package. */",
      ),
    ).toEqual([]);
  });

  it("flags an entry of the optional package deny list without printing it", () => {
    const denylist = parsePackageDenylist(" exampleServerBoot, ExampleAdapter ,,exampleServerBoot");
    expect(denylist).toEqual(["exampleServerBoot", "ExampleAdapter"]);
    expect(parsePackageDenylist(undefined)).toEqual([]);
    expect(scanImplementationSignatures("dist/index.mjs", "export function exampleServerBoot() {}", denylist)).toEqual([
      "dist/index.mjs: implementation signature (package denylist entry)",
    ]);
    // Whole words only, case-sensitive; nothing is flagged without a deny list.
    expect(
      scanImplementationSignatures(
        "dist/index.mjs",
        "const exampleServerBootstrap = 1; const exampleadapter = 2;",
        denylist,
      ),
    ).toEqual([]);
    expect(scanImplementationSignatures("dist/index.mjs", "export function exampleServerBoot() {}")).toEqual([]);
  });

  it("allows process spawn and environment pass-through only in the local tooling", () => {
    expect(
      scanImplementationSignatures(
        "dist/operations/adapters/node-process-executor.mjs",
        'import { spawn } from "node:child_process"; spawn("next", [], { env: { ...process.env } });',
      ),
    ).toEqual([]);
    expect(scanImplementationSignatures("dist/cli/bin/botanarede.mjs", 'import "node:child_process";')).toEqual([]);
    expect(scanImplementationSignatures("package.json", '{"devDependencies":{"firebase-admin":"14.5.1"}}')).toEqual([]);
  });
});

describe("installed package root", () => {
  it("resolves the isolated-linker symlink so sibling dependencies stay reachable", async () => {
    const base = await realpath(await mkdtemp(resolve(tmpdir(), "verify-package-root-")));
    try {
      // pnpm layout: the real package and its non-hoisted dependency are siblings in the store.
      const store = resolve(base, "store/node_modules");
      await mkdir(resolve(store, "@botanarede/sdk"), { recursive: true });
      await mkdir(resolve(store, "dep"), { recursive: true });
      await writeFile(resolve(store, "@botanarede/sdk/package.json"), "{}");
      await writeFile(resolve(store, "dep/package.json"), '{"name":"dep","main":"index.js"}');
      await writeFile(resolve(store, "dep/index.js"), "");
      const link = resolve(base, "fixture/node_modules/@botanarede/sdk");
      await mkdir(resolve(link, ".."), { recursive: true });
      await symlink(resolve(store, "@botanarede/sdk"), link);

      const fromLink = () => createRequire(resolve(link, "package.json")).resolve("dep");
      expect(fromLink).toThrow(); // the symlinked path cannot see the sibling
      const root = await installedPackageRoot(resolve(base, "fixture"));
      expect(root).toBe(resolve(store, "@botanarede/sdk"));
      expect(createRequire(resolve(root, "package.json")).resolve("dep")).toBe(resolve(store, "dep/index.js"));
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });
});
