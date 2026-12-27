/**
 * Builds the React render engine's browser runtime: one minified ESM bundle of
 * `src/react/render/browser/runtime.ts` (React, React DOM and the SDK components inlined), named by its content hash and
 * written with the lazily loaded `app-check.<hash>.js` chunk (the attestation adapter and `firebase`), the site icon
 * and `engine-assets.json` to `dist/react/render/runtime/`. The API loads these files and
 * passes them to `renderRelease` as `engine`. Same sources give the same bytes, so the same hash.
 *
 * `engine-assets.json` records the React DOM version the bundle inlined, and
 * two modules let the API use the package's own build, never a rebuild:
 * - `dist/react/render/engine/index.mjs` — the engine (`src/react/render/index.ts`) with React, React DOM (browser
 *   server renderer, no `node:` module), react-markdown and zod inlined, so the server render runs on the same React
 *   pair as the browser bundle whatever React the host app (or its framework) provides;
 * - `dist/react/render/engine/assets.mjs` — `ENGINE_ASSETS`, the runtime bundle and icon bytes (base64) with the
 *   version and the React DOM version, so a bundler includes them without file tracing.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { build } from "tsdown";

const root = resolve(import.meta.dirname, "..");
const tmp = join(root, "dist", ".render-runtime-build");
const out = join(root, "dist", "react", "render", "runtime");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Builds one self-contained, minified browser module and returns its bytes. */
async function bundleForBrowser(name, entry, { plugins = [], define = {} } = {}) {
  const outDir = join(tmp, name);
  await build({
    config: false,
    entry: { [name]: join(root, entry) },
    outDir,
    format: "esm",
    platform: "browser",
    target: "es2022",
    minify: true,
    dts: false,
    clean: false,
    hash: false,
    logLevel: "warn",
    define: { "process.env.NODE_ENV": JSON.stringify("production"), ...define },
    deps: { alwaysBundle: [/.*/] },
    plugins,
    outputOptions: { codeSplitting: false },
    outExtensions: () => ({ js: ".js" }),
  });
  const built = (await readdir(outDir)).filter((file) => file.endsWith(".js"));
  if (built.length !== 1) throw new Error(`Expected one ${name} bundle, found: ${built.join(", ")}`);
  const bundle = await readFile(join(outDir, built[0]));
  if (/\bprocess\.env\b/.test(bundle.toString("utf8"))) throw new Error(`The ${name} bundle reads process.env`);
  return bundle;
}

await rm(tmp, { recursive: true, force: true });

// The attestation adapter and `firebase` are their own chunk, which the runtime loads only for a page with a form.
// `firebase` can read build defaults from the environment; the browser chunk has none to read.
const chunk = await bundleForBrowser("app-check", "src/attestation/app-check/index.ts", {
  define: { "process.env": "undefined" },
});
const chunkFile = `app-check.${sha256(chunk).slice(0, 16)}.js`;
let chunkImports = 0;
const bundle = await bundleForBrowser("runtime", "src/react/render/browser/runtime.ts", {
  plugins: [
    {
      name: "app-check-chunk",
      resolveId(source) {
        if (!source.endsWith("/attestation/app-check/index.js")) return null;
        chunkImports += 1;
        return { id: `./${chunkFile}`, external: true };
      },
    },
  ],
});
if (chunkImports === 0 || !bundle.includes(chunkFile)) throw new Error("The runtime does not load the app-check chunk");
const icon = await readFile(join(root, "src/render/assets/icon.svg"));
const hash = sha256(bundle).slice(0, 16);
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await writeFile(join(out, `runtime.${hash}.js`), bundle);
await writeFile(join(out, chunkFile), chunk);
await writeFile(join(out, "icon.svg"), icon);
const reactDom = JSON.parse(await readFile(join(root, "node_modules/react-dom/package.json"), "utf8")).version;
const react = JSON.parse(await readFile(join(root, "node_modules/react/package.json"), "utf8")).version;
if (react !== reactDom) throw new Error(`React ${react} and React DOM ${reactDom} differ`);
const assets = {
  schema: 1,
  // The React DOM version the bundle inlined; the engine refuses a server render on another one.
  react: reactDom,
  // The release id depends on it, so a new bundle gives a new release.
  version: `${pkg.version}+${hash}`,
  files: [
    {
      path: `/_cms/static/runtime.${hash}.js`,
      file: `runtime.${hash}.js`,
      type: "text/javascript; charset=utf-8",
      sha256: sha256(bundle),
    },
    { path: "/icon.svg", file: "icon.svg", type: "image/svg+xml", sha256: sha256(icon) },
    {
      path: `/_cms/static/${chunkFile}`,
      file: chunkFile,
      type: "text/javascript; charset=utf-8",
      sha256: sha256(chunk),
    },
  ],
};
await writeFile(join(out, "engine-assets.json"), `${JSON.stringify(assets, null, 2)}\n`);
await rm(tmp, { recursive: true, force: true });
console.log(`Render runtime: runtime.${hash}.js (${bundle.length} bytes), ${chunkFile} (${chunk.length} bytes)`);

// The self-contained server engine and the assets module.
const engineOut = join(root, "dist", "react", "render", "engine");
await rm(engineOut, { recursive: true, force: true });
await build({
  config: false,
  entry: { index: join(root, "src/react/render/index.ts") },
  outDir: engineOut,
  format: "esm",
  // Node conditions (the API runs it), with React DOM's edge server renderer (no `node:` module, no open handle).
  platform: "node",
  target: "es2022",
  minify: false,
  dts: false,
  clean: false,
  hash: false,
  logLevel: "warn",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  alias: { "react-dom/server": "react-dom/server.edge" },
  deps: { alwaysBundle: [/.*/] },
  // The Markdown renderer is a dynamic import in the source (an optional peer); the engine inlines it into one module.
  outputOptions: { codeSplitting: false },
  outExtensions: () => ({ js: ".mjs" }),
});
const engineFiles = (await readdir(engineOut)).sort();
if (engineFiles.join(",") !== "index.mjs")
  throw new Error(`Expected one engine module, found: ${engineFiles.join(", ")}`);
const engineCode = await readFile(join(engineOut, "index.mjs"), "utf8");
// Only vfile's Node path helpers may stay external; any other import, an environment read or a spawn fails the build.
const externals = [...engineCode.matchAll(/^\s*import\s[^"']*["']([^"']+)["']/gm)].map((m) => m[1]);
const allowedExternals = new Set(["node:path", "node:process", "node:url"]);
if (
  /\bprocess\.env\b/.test(engineCode) ||
  /\brequire\(/.test(engineCode) ||
  externals.some((name) => !allowedExternals.has(name))
) {
  throw new Error(`The server engine reads process.env or keeps an external import: ${externals.join(", ")}`);
}
const base64 = (bytes) => Buffer.from(bytes).toString("base64");
const assetsModule = `/** Generated by scripts/build-render-runtime.mjs. The engine assets of this package build. */
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export const ENGINE_ASSETS = Object.freeze({
  version: ${JSON.stringify(assets.version)},
  react: ${JSON.stringify(reactDom)},
  files: Object.freeze([
${[bundle, icon, chunk]
  .map((content, index) => {
    const { path, type } = assets.files[index];
    return `    Object.freeze({ path: ${JSON.stringify(path)}, type: ${JSON.stringify(type)}, content: bytes(${JSON.stringify(base64(content))}) }),`;
  })
  .join("\n")}
  ]),
});
`;
await writeFile(join(engineOut, "assets.mjs"), assetsModule);
await writeFile(
  join(engineOut, "assets.d.ts"),
  `import type { EngineAssets } from "../index.js";\n/** The engine assets of this package build (runtime bundle, icon, version, React DOM version). */\nexport declare const ENGINE_ASSETS: EngineAssets;\n`,
);
console.log(`Render engine: engine/index.mjs (${engineCode.length} bytes), React ${reactDom}`);
