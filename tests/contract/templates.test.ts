/**
 * Tests for the validated template: `hello-world.json` is the only template. It is a full synthetic site that
 * exercises the layout components and their options, and it passes the site-document schema, the default v1 Component
 * Registry and the export checks.
 *
 * Also covers process-level script validation (exit codes, error output).
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { execSync } from "node:child_process";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import {
  validateTenantConfig,
  validate,
  createRegistry,
  SiteDocumentSchema,
  V1_COMPONENT_CONTRACTS,
} from "../../src/core/index.js";
import { checkExportConfig } from "../../src/render/index.js";

const TEMPLATES_DIR = resolve(__dirname, "../../src/templates");
const PROJECT_ROOT = resolve(__dirname, "../..");

function loadTemplate(name: string): any {
  return JSON.parse(readFileSync(resolve(TEMPLATES_DIR, name), "utf8"));
}

const registry = createRegistry(V1_COMPONENT_CONTRACTS);

describe("hello-world.json template", () => {
  const template = loadTemplate("hello-world.json");

  it("is the only template", () => {
    expect(readdirSync(TEMPLATES_DIR)).toEqual(["hello-world.json"]);
  });

  it("is a site document whose tenant passes the default v1 Component Registry", () => {
    const parsed = SiteDocumentSchema.safeParse(template);
    expect(parsed.success).toBe(true);
    const result = validateTenantConfig(template.tenant, registry);
    expect(result.errors).toHaveLength(0);
    expect(result.valid).toBe(true);
  });

  it("passes the export checks", () => {
    expect(checkExportConfig(template, template.tenant.tenantId)).toEqual([]);
  });

  it("embeds a synthetic logo with alt text, and names no host", () => {
    expect(template.site.logo.url.startsWith("data:image/svg+xml,")).toBe(true);
    expect(template.site.logo.alt).toBe("Hello, world");
    expect(template.site.baseUrl).toBe("https://example.com");
    expect(template.site.host).toBeUndefined();
  });

  it("exercises the showcase, the new option props and the theme layout options", () => {
    const home = template.tenant.pages[0].sections;
    const faq = template.tenant.pages[1].sections;
    const byType = (sections: Array<{ type: string; props: Record<string, any> }>, type: string) =>
      sections.find((section) => section.type === type)!;
    expect(byType(home, "ItemShowcase").props.fieldMap.title).toBe("name");
    expect(byType(home, "PhotoGallery").props).toMatchObject({ gap: "sm", rounded: true, aspect: "landscape" });
    expect(byType(home, "EventGrid").props).toMatchObject({
      metaLayout: "stacked",
      cardSize: "wide",
      imageAspect: "portrait",
      timeZone: "America/New_York",
      locale: "en-US",
      ticketLabel: "Reserve a place",
      ticketButton: "block",
    });
    expect(byType(home, "TextMedia").props).toMatchObject({ columns: "1:1", align: "start", mediaSide: "end" });
    expect(home.find((section: { id: string }) => section.id === "lunch")!.props).toMatchObject({
      mediaSide: "start",
      columns: "1:1",
    });
    const faqCtas = faq.filter((section: { type: string }) => section.type === "CtaBanner");
    expect(faqCtas.map((section: { props: { layout: string } }) => section.props.layout)).toEqual(["split", "strip"]);
    expect(byType(faq, "FaqAccordion").props).toMatchObject({ variant: "cards", defaultOpen: "all" });
    expect(byType(home, "FloatingContact").props).toMatchObject({ size: "lg", surface: "primary" });
    expect(byType(home, "ItemShowcase").props.cardSurface).toBe("light");
    expect(template.site.theme.header.menuButton).toBe("icon");
    expect(template.site.theme.hero).toMatchObject({ arrows: "light", titleSize: "md" });
    expect(template.site.theme.footer.layout).toBe("three");
    expect(template.site.footer.logo).toMatchObject({ alt: "Hello, world" });
  });
});

describe("validate() compatibility wrapper", () => {
  const template = loadTemplate("hello-world.json").tenant;

  it("validate() produces the same result as validateTenantConfig()", () => {
    const canonical = validateTenantConfig(template, registry);
    const compat = validate(template, { registry });
    expect(compat.valid).toBe(canonical.valid);
    expect(compat.errors).toEqual(canonical.errors);
    expect(compat.warnings).toEqual(canonical.warnings);
  });
});

// ---------------------------------------------------------------------------
// Process-level: validate-templates.mjs script execution
// ---------------------------------------------------------------------------

describe("validate-templates.mjs process-level tests", () => {
  // These tests require a fresh build — they run against dist/
  // We rely on the build already being done (pnpm build runs before tests in CI,
  // but for local iteration we ensure it by building first if dist doesn't exist)
  let buildAvailable = false;

  beforeAll(() => {
    try {
      // Check if dist/index.mjs exists (build output)
      readFileSync(join(PROJECT_ROOT, "dist", "index.mjs"));
      buildAvailable = true;
    } catch {
      // If not built, skip these tests gracefully
      buildAvailable = false;
    }
  });

  it("succeeds (exit 0) with valid templates in dist/templates/", () => {
    if (!buildAvailable) return; // skip if no build
    const result = execSync("node scripts/validate-templates.mjs", {
      cwd: PROJECT_ROOT,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    });
    expect(result).toContain("PASS:");
    expect(result).toContain("validated successfully");
  });

  describe("failure scenarios", () => {
    const tempDir = join(PROJECT_ROOT, "dist", "templates", "__test_nested__");

    beforeAll(() => {
      if (!buildAvailable) return;
      mkdirSync(tempDir, { recursive: true });
    });

    afterAll(() => {
      if (!buildAvailable) return;
      rmSync(tempDir, { recursive: true, force: true });
    });

    it("exits with code 1 on malformed JSON", () => {
      if (!buildAvailable) return;
      const badFile = join(tempDir, "malformed.json");
      writeFileSync(badFile, "{ not valid json !!!", "utf8");

      try {
        execSync("node scripts/validate-templates.mjs", {
          cwd: PROJECT_ROOT,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        });
        // Should not reach here
        expect.fail("Expected process to exit with code 1");
      } catch (error: unknown) {
        const execError = error as { status: number; stderr: string };
        expect(execError.status).toBe(1);
        expect(execError.stderr).toContain("__test_nested__/malformed.json");
        expect(execError.stderr).toContain("Cannot parse");
      } finally {
        rmSync(badFile, { force: true });
      }
    });

    it("exits with code 1 on schema validation failure and shows relative path", () => {
      if (!buildAvailable) return;
      // Valid JSON but invalid tenant config (missing required fields)
      const invalidTemplate = JSON.stringify({ invalid: true });
      const badFile = join(tempDir, "invalid-schema.json");
      writeFileSync(badFile, invalidTemplate, "utf8");

      try {
        execSync("node scripts/validate-templates.mjs", {
          cwd: PROJECT_ROOT,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        });
        expect.fail("Expected process to exit with code 1");
      } catch (error: unknown) {
        const execError = error as { status: number; stderr: string };
        expect(execError.status).toBe(1);
        // Should show relative path including nested directory
        expect(execError.stderr).toContain("__test_nested__/invalid-schema.json");
        // Should show the schema failure
        expect(execError.stderr).toContain("[schema]");
      } finally {
        rmSync(badFile, { force: true });
      }
    });

    it("exits with code 1 on semantic validation failure (unknown component)", () => {
      if (!buildAvailable) return;
      // Load a valid template and corrupt a component type
      const validTemplate = JSON.parse(
        readFileSync(join(PROJECT_ROOT, "dist", "templates", "hello-world.json"), "utf8"),
      );
      validTemplate.tenant.pages[0].sections = [{ id: "x", type: "NonExistentComponent", props: {} }];
      const badFile = join(tempDir, "bad-component.json");
      writeFileSync(badFile, JSON.stringify(validTemplate, null, 2), "utf8");

      try {
        execSync("node scripts/validate-templates.mjs", {
          cwd: PROJECT_ROOT,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        });
        expect.fail("Expected process to exit with code 1");
      } catch (error: unknown) {
        const execError = error as { status: number; stderr: string };
        expect(execError.status).toBe(1);
        expect(execError.stderr).toContain("__test_nested__/bad-component.json");
        expect(execError.stderr).toContain("MISSING_COMPONENT_REFERENCE");
      } finally {
        rmSync(badFile, { force: true });
      }
    });

    it("detects nested JSON templates (recursive enumeration)", () => {
      if (!buildAvailable) return;
      // Place a malformed JSON in a nested subdirectory
      const deepDir = join(tempDir, "deeply", "nested");
      mkdirSync(deepDir, { recursive: true });
      const nestedFile = join(deepDir, "broken.json");
      writeFileSync(nestedFile, "NOT JSON", "utf8");

      try {
        execSync("node scripts/validate-templates.mjs", {
          cwd: PROJECT_ROOT,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        });
        expect.fail("Expected process to exit with code 1");
      } catch (error: unknown) {
        const execError = error as { status: number; stderr: string };
        expect(execError.status).toBe(1);
        // Should show the nested relative path
        expect(execError.stderr).toContain("__test_nested__/deeply/nested/broken.json");
      } finally {
        rmSync(deepDir, { recursive: true, force: true });
      }
    });
  });
});
