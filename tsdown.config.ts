import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: { index: "src/core/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    clean: true,
    deps: {
      neverBundle: ["zod", "react", "react-markdown"],
    },
  },
  {
    // The only home of API contracts. Root imports contract types only,
    // so contract values (USER_ROLES, UserAdminError) have one runtime copy here.
    entry: { "contracts/index": "src/contracts/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Framework-free form submission controller for the connected components.
    entry: { "forms/index": "src/forms/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Browser attestation: the framework-free port with its development adapter, and the App Check adapter.
    // `firebase` stays an optional peer, imported dynamically.
    entry: {
      "attestation/index": "src/attestation/index.ts",
      "attestation/app-check/index": "src/attestation/app-check/index.ts",
    },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod", /^firebase(?:\/|$)/],
    },
  },
  {
    // Self-host static deploy contracts. Types and generator contracts only.
    // Imports only from contracts. See ADR 0001.
    entry: { "deploy/index": "src/deploy/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Design-source contracts, adapter port and the structured-tree adapter.
    entry: { "design/index": "src/design/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Agent tool definitions: contracts only. Imports only zod.
    entry: { "agent-tools/index": "src/agent-tools/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // The default text catalogue and the document text functions: framework-free.
    entry: { "text/index": "src/text/entry.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Framework-free behaviours core: dispatch, static handlers against ports, manifest, conformance.
    entry: { "behaviors/index": "src/behaviors/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Framework-free motion core: the token scale, MotionStylePort and the default CSS-variables adapter.
    entry: { "motion/index": "src/motion/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Framework-free interactions core: native dialog modal helpers and focus utilities.
    entry: { "interactions/index": "src/interactions/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod", "react", "react-markdown"],
    },
  },
  {
    entry: { "theme/index": "src/theme/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod", "react", "react-markdown"],
    },
  },
  {
    entry: { "react/components/index": "src/react/components/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod", "react", "react-markdown", "csstype"],
    },
  },
  {
    // Framework-neutral release helpers.
    entry: { "render/index": "src/render/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // The React render engine (non-API). React, React DOM and react-markdown stay peers.
    entry: { "react/render/index": "src/react/render/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod", "react", "react-dom", "react-dom/server", "react-markdown", "csstype"],
    },
  },
  {
    entry: {
      "cli/scaffold": "src/cli/index.ts",
      "operations/index": "src/operations/index.ts",
      "operations/adapters/node-filesystem": "src/operations/adapters/node-filesystem.ts",
      "operations/adapters/node-process-executor": "src/operations/adapters/node-process-executor.ts",
    },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod", "react", "react-markdown"],
    },
  },
  {
    // Connector contracts: shapes only, no network code. Imports only zod.
    entry: { "connectors/index": "src/connectors/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Conformance kit for connector adapters: no test framework, no network. Imports only zod.
    entry: { "connectors/testing/index": "src/connectors/testing/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod"],
    },
  },
  {
    // Framework-free dock core: state, keyboard map and static markup.
    entry: { "dock/index": "src/dock/index.ts" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod", "react"],
    },
  },
  {
    // Thin React adapter; React stays an optional peer.
    entry: { "react/dock/index": "src/react/dock/index.tsx" },
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    dts: true,
    deps: {
      neverBundle: ["zod", "react"],
    },
  },
]);
