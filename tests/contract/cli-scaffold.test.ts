/**
 * CLI Scaffold Service Tests.
 *
 * Validates scaffoldProject behavior:
 * - Successful scaffold with valid template
 * - Validation failure with corrupted template (no files written)
 * - Template not found
 * - Directory not empty detection
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import { scaffoldProject, SDK_PACKAGE_NAME, CLI_BIN_NAME } from "../../src/cli/scaffold.js";
import type { ScaffoldConfig } from "../../src/cli/scaffold-types.js";
import type { FilesystemPort } from "../../src/operations/filesystem-port.js";

// ---------------------------------------------------------------------------
// In-Memory Filesystem Stub
// ---------------------------------------------------------------------------

class InMemoryFilesystem implements FilesystemPort {
  private files = new Map<string, string>();

  async exists(path: string): Promise<boolean> {
    // Check exact file match or if any file starts with path/ (directory)
    if (this.files.has(path)) return true;
    for (const key of this.files.keys()) {
      if (key.startsWith(path + "/")) return true;
    }
    return false;
  }

  async copyFile(source: string, destination: string): Promise<void> {
    const content = this.files.get(source);
    if (content === undefined) throw new Error(`Source not found: ${source}`);
    this.files.set(destination, content);
  }

  async ensureDir(_path: string): Promise<void> {
    // No-op for in-memory
  }

  async readFile(path: string): Promise<string> {
    const content = this.files.get(path);
    if (content === undefined) throw new Error(`File not found: ${path}`);
    return content;
  }

  async writeFile(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }

  async deleteFile(path: string): Promise<void> {
    this.files.delete(path);
  }

  async readDir(path: string): Promise<string[]> {
    const prefix = path.endsWith("/") ? path : path + "/";
    const entries = new Set<string>();
    for (const key of this.files.keys()) {
      if (key.startsWith(prefix)) {
        // Get the immediate child name (first segment after prefix)
        const relative = key.slice(prefix.length);
        const firstSegment = relative.split("/")[0];
        if (firstSegment) entries.add(firstSegment);
      }
    }
    return [...entries];
  }

  // Test helpers
  setFile(path: string, content: string): void {
    this.files.set(path, content);
  }

  getFile(path: string): string | undefined {
    return this.files.get(path);
  }

  hasFile(path: string): boolean {
    return this.files.has(path);
  }

  getAllFiles(): string[] {
    return [...this.files.keys()].sort();
  }
}

// ---------------------------------------------------------------------------
// Template Fixture: the package's own hello-world site document
// ---------------------------------------------------------------------------

const HELLO_WORLD = readFileSync(resolve(__dirname, "../../src/templates/hello-world.json"), "utf8");

const INVALID_TEMPLATE = JSON.stringify({ site: { title: 1 }, tenant: { tenantId: "INVALID_UPPERCASE", pages: [] } });

const noProblems = () => [] as string[];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("scaffoldProject", () => {
  let filesystem: InMemoryFilesystem;
  const templatesDir = "/templates";
  const SDK_VERSION = (
    JSON.parse(readFileSync(resolve(__dirname, "../../package.json"), "utf8")) as { version: string }
  ).version;
  const deps = () => ({ filesystem, templatesDir, sdkVersion: SDK_VERSION, checkDocument: noProblems });

  beforeEach(() => {
    filesystem = new InMemoryFilesystem();
    filesystem.setFile(`${templatesDir}/hello-world.json`, HELLO_WORLD);
  });

  it("writes only site.json, package.json and .gitignore", async () => {
    const config: ScaffoldConfig = { targetDir: "/projects/new-site", template: "hello-world", projectName: "my-site" };
    const result = await scaffoldProject(config, deps());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.projectDir).toBe("/projects/new-site");
    expect(result.template).toBe("hello-world");
    expect(result.filesCreated).toEqual(["site.json", "package.json", ".gitignore"]);
    expect(filesystem.getAllFiles().filter((f) => f.startsWith("/projects/"))).toEqual([
      "/projects/new-site/.gitignore",
      "/projects/new-site/package.json",
      "/projects/new-site/site.json",
    ]);

    // site.json is the template, byte for byte
    expect(filesystem.getFile("/projects/new-site/site.json")).toBe(HELLO_WORLD);

    // package.json: one dependency on the SDK, scripts dev and build, names from the constants
    const pkgJson = JSON.parse(filesystem.getFile("/projects/new-site/package.json")!);
    expect(pkgJson.name).toBe("my-site");
    expect(pkgJson.scripts).toEqual({ dev: `${CLI_BIN_NAME} dev`, build: `${CLI_BIN_NAME} build` });
    expect(pkgJson.dependencies).toEqual({ [SDK_PACKAGE_NAME]: SDK_VERSION });
    expect(pkgJson.dependencies[SDK_PACKAGE_NAME]).not.toMatch(/^[\^~]/);
    expect(pkgJson.dependencies[SDK_PACKAGE_NAME]).not.toBe("0.0.0");
    expect(pkgJson.devDependencies).toBeUndefined();
    expect(JSON.stringify(pkgJson)).not.toContain("next");

    expect(filesystem.getFile("/projects/new-site/.gitignore")).toContain("out/");
    expect(filesystem.getFile("/projects/new-site/.gitignore")).toContain(".cms/");
  });

  it("uses the template name as the default project name", async () => {
    const result = await scaffoldProject({ targetDir: "/projects/new-site", template: "hello-world" }, deps());
    expect(result.ok).toBe(true);
    const pkgJson = JSON.parse(filesystem.getFile("/projects/new-site/package.json")!);
    expect(pkgJson.name).toBe("hello-world");
  });

  it("fails with TEMPLATE_NOT_FOUND for unknown template", async () => {
    const result = await scaffoldProject({ targetDir: "/projects/new-site", template: "landing-page" as any }, deps());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("TEMPLATE_NOT_FOUND");
    expect(result.message).toContain("landing-page");
    expect(result.message).toContain("Available: hello-world");
  });

  it("fails with TEMPLATE_NOT_FOUND when template file is missing from disk", async () => {
    filesystem = new InMemoryFilesystem();
    const result = await scaffoldProject({ targetDir: "/projects/new-site", template: "hello-world" }, deps());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("TEMPLATE_NOT_FOUND");
  });

  it("fails with TEMPLATE_VALIDATION_FAILED when template is invalid and writes nothing", async () => {
    filesystem.setFile(`${templatesDir}/hello-world.json`, INVALID_TEMPLATE);
    const result = await scaffoldProject({ targetDir: "/projects/new-site", template: "hello-world" }, deps());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("TEMPLATE_VALIDATION_FAILED");
    expect(result.validationErrors!.length).toBeGreaterThan(0);
    expect(filesystem.getAllFiles().some((f) => f.startsWith("/projects/"))).toBe(false);
  });

  it("fails with TEMPLATE_VALIDATION_FAILED when the engine checks report a problem and writes nothing", async () => {
    const result = await scaffoldProject(
      { targetDir: "/projects/new-site", template: "hello-world" },
      { filesystem, templatesDir, sdkVersion: SDK_VERSION, checkDocument: () => ["logo-only: no sections"] },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("TEMPLATE_VALIDATION_FAILED");
    expect(result.validationErrors).toEqual(["[engine] logo-only: no sections"]);
    expect(filesystem.getAllFiles().some((f) => f.startsWith("/projects/"))).toBe(false);
  });

  it("fails with TEMPLATE_VALIDATION_FAILED for unparseable JSON", async () => {
    filesystem.setFile(`${templatesDir}/hello-world.json`, "{ not valid json");
    const result = await scaffoldProject({ targetDir: "/projects/new-site", template: "hello-world" }, deps());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("TEMPLATE_VALIDATION_FAILED");
    expect(result.message).toContain("parse");
  });

  it("fails with DIRECTORY_NOT_EMPTY when target has existing files", async () => {
    filesystem.setFile("/projects/existing/some-file.txt", "content");
    const result = await scaffoldProject({ targetDir: "/projects/existing", template: "hello-world" }, deps());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("DIRECTORY_NOT_EMPTY");
  });

  it("succeeds when target directory exists but is empty", async () => {
    const result = await scaffoldProject({ targetDir: "/projects/empty-dir", template: "hello-world" }, deps());
    expect(result.ok).toBe(true);
  });

  it("fails with WRITE_FAILED when filesystem write throws", async () => {
    const smartFailingFs: FilesystemPort = {
      async exists(path: string) {
        return path === `${templatesDir}/hello-world.json`;
      },
      async copyFile() {},
      async ensureDir() {},
      async readFile(path: string) {
        if (path === `${templatesDir}/hello-world.json`) return HELLO_WORLD;
        throw new Error("not found");
      },
      async writeFile() {
        throw new Error("Disk full");
      },
      async deleteFile() {},
      async readDir() {
        return [];
      },
    };
    const result = await scaffoldProject(
      { targetDir: "/projects/broken", template: "hello-world" },
      { filesystem: smartFailingFs, templatesDir, sdkVersion: SDK_VERSION, checkDocument: noProblems },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("WRITE_FAILED");
    expect(result.message).toContain("Disk full");
  });
});
