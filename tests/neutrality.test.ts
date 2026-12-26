import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const verifier = resolve("scripts/verify-neutrality.mjs");

// Credential-shaped strings are assembled at runtime so this test file never
// contains a literal that the guard itself would flag.
const PRIVATE_KEY_HEADER = ["-----BEGIN", "PRIVATE", "KEY-----"].join(" ");
const GOOGLE_API_KEY = "AI" + "za" + "A".repeat(35);
const AWS_KEY_ID = "AK" + "IA" + "B".repeat(16);
const SERVICE_ACCOUNT = `{"type": "service` + `_account"}`;

async function runFixture(files: Record<string, string>, denylist?: string) {
  const projectRoot = await mkdtemp(resolve(tmpdir(), "cms-neutrality-"));
  try {
    await Promise.all(
      Object.entries(files).map(async ([file, contents]) => {
        const path = resolve(projectRoot, file);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, contents);
      }),
    );
    const env = { ...process.env };
    delete env.TENANT_DENYLIST;
    if (denylist !== undefined) env.TENANT_DENYLIST = denylist;
    return spawnSync(process.execPath, [verifier, projectRoot], { encoding: "utf8", env });
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
}

describe("neutrality guard", () => {
  it("passes a clean tree when TENANT_DENYLIST is unset", async () => {
    const result = await runFixture({ "docs/readme.md": "A pilot tenant uses a reservation form.\n" });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("TENANT_DENYLIST unset");
  });

  it.each([
    ["private key block", PRIVATE_KEY_HEADER],
    ["Google API key", `apiKey: "${GOOGLE_API_KEY}"`],
    ["AWS access key id", AWS_KEY_ID],
    ["service account JSON", SERVICE_ACCOUNT],
  ])("fails on a %s", async (name, content) => {
    const result = await runFixture({ "src/config.ts": `${content}\n` });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`src/config.ts:1: credential pattern (${name})`);
  });

  it("fails on a denylisted identifier in contents, case-insensitively, without echoing it", async () => {
    const result = await runFixture(
      { "docs/notes.md": "line one\nThe ACME-Tenant site\n" },
      " acme-tenant , other-id ",
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("docs/notes.md:2: contains denylist entry #1");
    expect(result.stderr.toLowerCase()).not.toContain("acme-tenant");
  });

  it("fails on a denylisted identifier in a file name", async () => {
    const result = await runFixture({ "docs/acme-tenant-plan.md": "neutral text\n" }, "acme-tenant");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("file path contains denylist entry #1");
  });

  it("passes when denylisted identifiers are absent and ignores skipped directories", async () => {
    const result = await runFixture(
      {
        "docs/readme.md": "neutral text\n",
        "node_modules/pkg/index.js": `${PRIVATE_KEY_HEADER} acme-tenant\n`,
        "dist/index.mjs": "acme-tenant\n",
      },
      "acme-tenant",
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("1 denylist entries");
  });

  it.each([
    ["an acceptance-criterion id", "// " + "AC" + "3: page background"],
    ["a task id", 'describe("' + "T" + '4 panes", () => {})'],
    ["a story id", "// " + "Story " + "2" + ".1 follow-up"],
    ["a story reference", "// A later " + "sto" + "ry adds this"],
    ["a decision record id", "// see " + "AD" + "-1"],
    ["a requirement id", "// covers " + "FR" + "-12"],
    ["a quality requirement id", "// covers " + "NFR" + "-3"],
    ["a planning tool folder", "// from " + "_" + "bmad-output"],
  ])("fails on %s in every checked directory", async (_name, content) => {
    for (const file of ["src/a.ts", "tests/a.test.ts", "scripts/a.mjs", "docs/a.md", "website/src/a.astro"]) {
      const result = await runFixture({ [file]: `${content}\n` });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`${file}:1: internal planning label`);
    }
  });

  it("ignores planning-shaped text outside the checked directories, in generated files and on data-URI lines", async () => {
    const label = "// " + "AC" + "3 and a " + "sto" + "ry\n";
    const result = await runFixture({
      "examples/plan.md": label,
      "website/.astro/types.d.ts": label,
      "website/.reference-entrypoints/a.ts": label,
      "website/src/content/docs/components/a.md": label,
      "website/src/content/docs/reference/a.md": label,
      "website/pnpm-lock.yaml": label,
      "src/image.json": '{"url": "data:image/png;base64,AAAD4AAT1' + 'D5"}\n',
      "src/colors.css": "a { color: #" + "D41; }\n",
    });
    expect(result.status).toBe(0);
  });

  it("treats an empty TENANT_DENYLIST as unset", async () => {
    const result = await runFixture({ "docs/readme.md": "neutral text\n" }, " , ");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("TENANT_DENYLIST unset");
  });
});

describe("connector contracts scan", () => {
  it.each([
    ["quoted route literal", 'const path = "/things/list";', "route literal"],
    ["single-segment route literal", 'const path = "/things";', "route literal"],
    ["single-segment templated route literal", "const path = `${base}/things`;", "route literal"],
    ["templated route literal", "const path = `${base}/things/list`;", "route literal"],
    ["vault word", "// vault x", "credential-storage vocabulary"],
    ["decrypt word", "const plain = decryptThing();", "credential-storage vocabulary"],
    ["environment read", "const value = process.env.EXAMPLE_VALUE;", "environment read"],
    ["URL literal", 'const base = "https://example.test/v1";', "URL or host literal"],
    ["IP literal", 'const base = "10.0.0.1";', "URL or host literal"],
    ["registry word", "// the adapter registry holds create()", "registry internals"],
  ])("fails on a %s in src/connectors", async (_name, content, label) => {
    const result = await runFixture({ "src/connectors/leak.ts": `${content}\n` });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`src/connectors/leak.ts:1: connector contract reveals implementation (${label})`);
  });

  it("fails on a platform name that only the denylist supplies, without echoing it", async () => {
    const result = await runFixture(
      { "src/connectors/names.ts": 'const name = "ACME_WIDGET_TOKEN";\n' },
      "acme_widget_",
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("src/connectors/names.ts:1: contains denylist entry #1");
    expect(result.stderr.toLowerCase()).not.toContain("acme_widget");
  });

  it("passes the same source when the denylist does not list the name", async () => {
    const result = await runFixture({ "src/connectors/names.ts": 'const name = "ACME_WIDGET_TOKEN";\n' });
    expect(result.status).toBe(0);
  });

  it("passes neutral connector sources and does not apply the scan outside src/connectors", async () => {
    const result = await runFixture({
      "src/connectors/ok.ts": "export const CONNECTOR_CONTRACT_VERSION = 1; // shapes only\n",
      "src/other/vault.ts": 'export const route = "/things/x"; // vault registry\n',
      "docs/connectors.md": "The registry and the vault live in the platform.\n",
    });
    expect(result.status).toBe(0);
  });
});
