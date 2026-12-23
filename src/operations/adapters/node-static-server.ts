/**
 * Node Static Server — the local dev server of a release folder.
 *
 * Listens on 127.0.0.1 only and answers from the folder's `cms-release.json` (read per request, so a rebuild is
 * served at once) with {@link routeRequest}. `runDevServer` builds first, serves, and rebuilds when the site
 * document changes; a failed rebuild keeps the last good folder (the build never touches it on failure).
 */
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { unwatchFile, watchFile } from "node:fs";
import { resolve, sep } from "node:path";
import { RELEASE_MANIFEST_PATH, type ReleaseManifest } from "../../contracts/render/release-manifest.js";
import { routeRequest } from "../static-routing.js";
import { PREVIEW_PROBE_PATH } from "../preview-types.js";
import type { BuildResult } from "../build-types.js";

export const DEV_HOST = "127.0.0.1";

export interface StaticServer {
  readonly port: number;
  close(): Promise<void>;
}

async function readRelease(root: string, path: string): Promise<Buffer | null> {
  const full = resolve(root, `.${path}`);
  if (!full.startsWith(resolve(root) + sep)) return null;
  return readFile(full).catch(() => null);
}

/**
 * Serves `root` on 127.0.0.1:`port` (0 = any free port).
 * With `previewToken`, `GET` {@link PREVIEW_PROBE_PATH} answers `{"token": "<previewToken>"}`, which is how
 * `stopPreview` knows this server is the preview it started. No CORS header is sent, so a web page cannot read it.
 */
export async function startStaticServer(root: string, port: number, previewToken?: string): Promise<StaticServer> {
  const server: Server = createServer(async (request, response) => {
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (previewToken !== undefined && pathname === PREVIEW_PROBE_PATH && request.method === "GET") {
      response
        .writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" })
        .end(JSON.stringify({ token: previewToken }));
      return;
    }
    const manifestBytes = await readRelease(root, RELEASE_MANIFEST_PATH);
    if (!manifestBytes) {
      response.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" }).end("No build yet.\n");
      return;
    }
    const manifest = JSON.parse(manifestBytes.toString("utf8")) as ReleaseManifest;
    const route = routeRequest(manifest, pathname);
    if (route.status === 301) {
      response.writeHead(301, { ...route.headers, Location: route.location }).end();
      return;
    }
    const body = await readRelease(root, route.file);
    if (!body) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found.\n");
      return;
    }
    response.writeHead(route.status, route.headers).end(request.method === "HEAD" ? undefined : body);
  });
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(port, DEV_HOST, () => resolveListen());
  });
  const address = server.address();
  return {
    port: typeof address === "object" && address ? address.port : port,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}

export interface DevServerOptions {
  readonly outputPath: string;
  readonly documentPath: string;
  readonly port: number;
  /** Builds the site document into `outputPath` (prints its own problems). */
  readonly build: () => Promise<BuildResult>;
  readonly log: (message: string) => void;
  /** Poll interval of the document watch, in ms. */
  readonly interval?: number;
  /** The preview token this server answers (see {@link startStaticServer}). */
  readonly previewToken?: string;
}

/** Build, serve, and rebuild on every change of the site document. Resolves once the server listens. */
export async function runDevServer(options: DevServerOptions): Promise<StaticServer> {
  const first = await options.build();
  if (first.ok) options.log(`Built ${first.files} files`);
  const server = await startStaticServer(options.outputPath, options.port, options.previewToken);
  options.log(`Serving ${options.outputPath} on http://${DEV_HOST}:${server.port}`);
  let running: Promise<void> = Promise.resolve();
  // Poll by stat: survives editors that save by rename.
  watchFile(options.documentPath, { interval: options.interval ?? 300 }, (current, previous) => {
    if (current.mtimeMs === previous.mtimeMs && current.size === previous.size) return;
    running = running.then(async () => {
      const result = await options.build();
      options.log(result.ok ? `Rebuilt ${result.files} files` : "Rebuild failed; still serving the last good build");
    });
  });
  return {
    port: server.port,
    close: async () => {
      unwatchFile(options.documentPath);
      await running;
      await server.close();
    },
  };
}
