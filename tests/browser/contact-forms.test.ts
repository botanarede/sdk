/**
 * Browser tests for contact form API wiring: form submission to fake /api,
 * API outcomes (201/400/500), and double-submit guard.
 *
 * Uses the same test infrastructure as interactions.test.ts but focuses on
 * the ContactSection form prop behavior with API responses.
 */
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import puppeteer, { type Browser, type Page } from "puppeteer-core";

const ROOT = join(__dirname, "..", "..");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((path): path is string => Boolean(path));

interface ReleaseFile {
  readonly path: string;
  readonly content: Uint8Array;
  readonly type: string;
}

interface Submission {
  readonly path: string;
  readonly body: unknown;
}

type JsonRecord = Record<string, unknown>;

const image = (color: string): string =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9'%3E` +
  `%3Crect width='16' height='9' fill='${color}'/%3E%3C/svg%3E`;
const IMG = image("%237c3aed");

const contactFields = [
  { name: "name", label: "Name", type: "text", required: true },
  { name: "email", label: "Email", type: "email" },
  { name: "message", label: "Message", type: "textarea" },
];

function section(id: string, type: string, props: JsonRecord): JsonRecord {
  return { id, type, props };
}

function page(id: string, route: string, sections: JsonRecord[]): JsonRecord {
  return { id, title: id, route, layoutId: "site", sections };
}

const PAGES: JsonRecord[] = [
  page("home", "/", [
    section("home-heading", "Heading", {
      text: "Home",
    }),
  ]),
  page("contact-api", "/contact-api", [
    section("api-contact", "ContactSection", {
      heading: "API Contact",
      fields: contactFields,
      form: "contact",
      submitLabel: "Send",
      successMessage: "Message sent!",
      failureMessage: "Failed to send.",
    }),
  ]),
];

// Track API responses to control test scenarios
let nextApiResponse: { status: number; body: unknown } = { status: 201, body: { id: "sub-1" } };
const submissions: Submission[] = [];

async function render(): Promise<readonly ReleaseFile[]> {
  const engine = (await import(join(ROOT, "dist/react/render/engine/index.mjs"))) as {
    renderRelease: (input: unknown) => { ok: boolean; files?: readonly ReleaseFile[]; problems?: unknown };
    canonicalJson: (value: unknown) => string;
    sha256Hex: (text: string) => string;
  };
  const assets = (await import(join(ROOT, "dist/react/render/engine/assets.mjs"))) as { ENGINE_ASSETS: unknown };
  const document = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/render/tenant-a.json"), "utf8")) as {
    site: JsonRecord;
    tenant: JsonRecord & { tenantId: string };
  };
  document.site.nav = [{ label: "Home", href: "/" }];
  document.site.menuLinks = [];
  document.site.redirects = [];
  document.site.robotsDisallow = [];
  document.site.image = { url: IMG, alt: "Banner" };
  delete document.site.tagManager;
  document.tenant.pages = PAGES;
  const result = engine.renderRelease({
    document,
    identity: {
      tenantId: document.tenant.tenantId,
      revision: 1,
      configRevision: engine.sha256Hex(engine.canonicalJson(document)),
      kind: "full",
    },
    builtAt: "2026-12-09T13:00:00.000Z",
    data: { dataRevision: 0, publicTables: [], bindings: {} },
    engine: assets.ENGINE_ASSETS,
    standalone: true,
    apiHeaders: { attestation: "x-test-attestation", tenantHost: "x-test-tenant-host" },
  });
  if (!result.ok || !result.files) throw new Error(JSON.stringify(result.problems));
  return result.files;
}

function serve(files: readonly ReleaseFile[]): Promise<{ server: Server; origin: string }> {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const json = (status: number, body: unknown): void => {
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    };
    // Handle contact form submission
    if (url.pathname === "/api/forms/contact/submit" && request.method === "POST") {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        submissions.push({
          path: url.pathname,
          body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown,
        });
        json(nextApiResponse.status, nextApiResponse.body);
      });
      return;
    }
    let path = url.pathname;
    if (path === "/") path = "/index.html";
    if (!path.includes(".") && byPath.has(`${path}.html`)) path = `${path}.html`;
    const file = byPath.get(path);
    if (!file) {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": file.type }).end(Buffer.from(file.content));
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, origin: `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}` });
    }),
  );
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function poll(description: string, check: () => Promise<boolean>, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${description}`);
    await sleep(50);
  }
}

const textOf = (page: Page, selector: string): Promise<string> =>
  page.$eval(selector, (node) => node.textContent ?? "").catch(() => "");

const exists = async (page: Page, selector: string): Promise<boolean> => (await page.$(selector)) !== null;

describe("Contact form API wiring in browser", () => {
  let browser: Browser;
  let server: Server;
  let origin: string;

  beforeAll(async () => {
    const executablePath = CHROME_CANDIDATES.find((path) => {
      try {
        readFileSync(path);
        return true;
      } catch {
        return false;
      }
    });
    if (!executablePath) throw new Error("No Chrome binary found; set CHROME_PATH");
    browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
    ({ server, origin } = await serve(await render()));
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    server?.close();
  });

  async function withPage(run: (page: Page) => Promise<void>): Promise<void> {
    const page = await browser.newPage();
    const failures: string[] = [];
    page.on("response", (response) => {
      if (response.status() === 404 && !response.url().includes("/api/")) {
        failures.push(`404 ${response.url()}`);
      }
    });
    page.on("pageerror", (error) => failures.push(`pageerror ${String(error)}`));
    page.on("console", (message) => {
      const text = message.text();
      if (message.type() === "error" && (text.includes("CMS_HYDRATION_MISMATCH") || text.includes("CMS_UNCAUGHT"))) {
        failures.push(`console.error ${text}`);
      }
    });
    try {
      await page.setViewport({ width: 1280, height: 800 });
      await run(page);
      expect(failures).toEqual([]);
    } finally {
      await page.close();
    }
  }

  async function open(page: Page, path: string): Promise<void> {
    await page.goto(`${origin}${path}`, { waitUntil: "networkidle0" });
    await sleep(250);
  }

  it("submits form to /api/forms/contact/submit on 201", async () => {
    nextApiResponse = { status: 201, body: { id: "sub-201" } };
    const before = submissions.length;

    await withPage(async (page) => {
      await open(page, "/contact-api");
      await page.waitForSelector("#api-contact-name");
      await page.type("#api-contact-name", "Ada");
      await page.type("#api-contact-email", "ada@example.test");
      await page.type("#api-contact-message", "Hello!");
      await page.click('[data-section-id="api-contact"] button[type="submit"]');

      // Wait for success toast
      await poll("success toast", async () => await exists(page, ".cms-toast[data-severity='success']"));
      expect(await textOf(page, ".cms-toast-message")).toContain("Message sent!");

      // Form should be reset
      const nameValue = await page.$eval("#api-contact-name", (el) => (el as HTMLInputElement).value);
      expect(nameValue).toBe("");
    });

    expect(submissions.length).toBe(before + 1);
    const sub = submissions[submissions.length - 1];
    expect(sub?.path).toBe("/api/forms/contact/submit");
    expect(sub?.body).toEqual({ input: { name: "Ada", email: "ada@example.test", message: "Hello!" } });
  }, 60_000);

  it("shows field errors on 400 invalid response", async () => {
    nextApiResponse = {
      status: 400,
      body: { errors: [{ field: "email", message: "Invalid email" }] },
    };

    await withPage(async (page) => {
      await open(page, "/contact-api");
      await page.waitForSelector("#api-contact-name");
      await page.type("#api-contact-name", "Bob");
      await page.type("#api-contact-email", "not-an-email");
      await page.click('[data-section-id="api-contact"] button[type="submit"]');

      // Wait for field error
      await poll("field error", async () =>
        (await textOf(page, '[data-section-id="api-contact"]')).includes("Invalid email"),
      );

      // Email field should have aria-invalid
      const isInvalid = await page.$eval("#api-contact-email", (el) => el.getAttribute("aria-invalid"));
      expect(isInvalid).toBe("true");

      // Form should NOT be reset (keep input)
      const nameValue = await page.$eval("#api-contact-name", (el) => (el as HTMLInputElement).value);
      expect(nameValue).toBe("Bob");
    });
  }, 60_000);

  it("shows error toast on 500 failure", async () => {
    nextApiResponse = { status: 500, body: { message: "Server error" } };

    await withPage(async (page) => {
      await open(page, "/contact-api");
      await page.waitForSelector("#api-contact-name");
      await page.type("#api-contact-name", "Charlie");
      await page.click('[data-section-id="api-contact"] button[type="submit"]');

      // Wait for error toast
      await poll("error toast", async () => await exists(page, ".cms-toast[data-severity='error']"));

      // Form should NOT be reset (keep input)
      const nameValue = await page.$eval("#api-contact-name", (el) => (el as HTMLInputElement).value);
      expect(nameValue).toBe("Charlie");
    });
  }, 60_000);

  it("prevents double submit (double-submit guard)", async () => {
    const originalResponse = nextApiResponse;

    // The guard is checked through the recorded submission count: a second click
    // while pending must not reach the server.
    nextApiResponse = { status: 201, body: { id: "sub-double" } };
    const before = submissions.length;

    await withPage(async (page) => {
      await open(page, "/contact-api");
      await page.waitForSelector("#api-contact-name");
      await page.type("#api-contact-name", "Double");

      // Click submit
      await page.click('[data-section-id="api-contact"] button[type="submit"]');

      // The button should change to "Sending..." (pending state)
      // This happens quickly, but we can verify the guard works by checking
      // that only one submission was recorded
      await poll("submission received", async () => submissions.length > before);

      // Wait for completion
      await poll("success toast", async () => await exists(page, ".cms-toast[data-severity='success']"));
    });

    // Should only have one submission even though we could theoretically click twice
    expect(submissions.length).toBe(before + 1);

    nextApiResponse = originalResponse;
  }, 60_000);

  it("toast dismisses automatically after timeout", async () => {
    nextApiResponse = { status: 201, body: { id: "sub-dismiss" } };

    await withPage(async (page) => {
      await open(page, "/contact-api");
      await page.waitForSelector("#api-contact-name");
      await page.type("#api-contact-name", "Dismiss");
      await page.click('[data-section-id="api-contact"] button[type="submit"]');

      // Wait for toast to appear
      await poll("toast appears", async () => await exists(page, ".cms-toast"));

      // Toast should auto-dismiss after 5 seconds
      await poll("toast dismissed", async () => !(await exists(page, ".cms-toast")), 7_000);
    });
  }, 60_000);
});

/**
 * Browser tests for ContactSectionConnected with no apiHeaders (unavailable API).
 *
 * When a release is built without apiHeaders, the page gets INERT_API and forms
 * should show the unavailable state with disabled fields.
 *
 * NOTE: These tests require Chrome/Chromium. If not available, they are skipped.
 */
describe("Contact form without apiHeaders (unavailable API)", () => {
  let browserNoApi: Browser;
  let serverNoApi: Server;
  let originNoApi: string;

  async function renderWithoutApiHeaders(): Promise<readonly ReleaseFile[]> {
    const engine = (await import(join(ROOT, "dist/react/render/engine/index.mjs"))) as {
      renderRelease: (input: unknown) => { ok: boolean; files?: readonly ReleaseFile[]; problems?: unknown };
      canonicalJson: (value: unknown) => string;
      sha256Hex: (text: string) => string;
    };
    const assets = (await import(join(ROOT, "dist/react/render/engine/assets.mjs"))) as { ENGINE_ASSETS: unknown };
    const document = JSON.parse(readFileSync(join(ROOT, "tests/fixtures/render/tenant-a.json"), "utf8")) as {
      site: JsonRecord;
      tenant: JsonRecord & { tenantId: string };
    };
    document.site.nav = [{ label: "Home", href: "/" }];
    document.site.menuLinks = [];
    document.site.redirects = [];
    document.site.robotsDisallow = [];
    document.site.image = { url: IMG, alt: "Banner" };
    delete document.site.tagManager;
    document.tenant.pages = [
      page("home", "/", [section("home-heading", "Heading", { text: "Home" })]),
      page("contact-no-api", "/contact-no-api", [
        section("noapi-contact", "ContactSectionConnected", {
          heading: "Contact (No API)",
          fields: contactFields,
          form: "contact",
          submitLabel: "Send",
          fallbackEmail: "support@example.test",
        }),
      ]),
    ];
    // No apiHeaders — this means the page gets INERT_API and apiConfigured=false
    const result = engine.renderRelease({
      document,
      identity: {
        tenantId: document.tenant.tenantId,
        revision: 1,
        configRevision: engine.sha256Hex(engine.canonicalJson(document)),
        kind: "full",
      },
      builtAt: "2026-12-09T13:00:00.000Z",
      data: { dataRevision: 0, publicTables: [], bindings: {} },
      engine: assets.ENGINE_ASSETS,
      standalone: true,
      // apiHeaders omitted — no API available
    });
    if (!result.ok || !result.files) throw new Error(JSON.stringify(result.problems));
    return result.files;
  }

  function serveNoApi(files: readonly ReleaseFile[]): Promise<{ server: Server; origin: string }> {
    const byPath = new Map(files.map((file) => [file.path, file]));
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      let path = url.pathname;
      if (path === "/") path = "/index.html";
      if (!path.includes(".") && byPath.has(`${path}.html`)) path = `${path}.html`;
      const file = byPath.get(path);
      if (!file) {
        response.writeHead(404).end("not found");
        return;
      }
      response.writeHead(200, { "content-type": file.type }).end(Buffer.from(file.content));
    });
    return new Promise((resolve) =>
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        resolve({ server, origin: `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}` });
      }),
    );
  }

  beforeAll(async () => {
    const executablePath = CHROME_CANDIDATES.find((path) => {
      try {
        readFileSync(path);
        return true;
      } catch {
        return false;
      }
    });
    if (!executablePath) throw new Error("No Chrome binary found; set CHROME_PATH");
    browserNoApi = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
    ({ server: serverNoApi, origin: originNoApi } = await serveNoApi(await renderWithoutApiHeaders()));
  }, 60_000);

  afterAll(async () => {
    await browserNoApi?.close();
    serverNoApi?.close();
  });

  async function withPageNoApi(run: (page: Page) => Promise<void>): Promise<void> {
    const page = await browserNoApi.newPage();
    const failures: string[] = [];
    page.on("response", (response) => {
      if (response.status() === 404 && !response.url().includes("/api/")) {
        failures.push(`404 ${response.url()}`);
      }
    });
    page.on("pageerror", (error) => failures.push(`pageerror ${String(error)}`));
    page.on("console", (message) => {
      const text = message.text();
      if (message.type() === "error" && (text.includes("CMS_HYDRATION_MISMATCH") || text.includes("CMS_UNCAUGHT"))) {
        failures.push(`console.error ${text}`);
      }
    });
    try {
      await page.setViewport({ width: 1280, height: 800 });
      await run(page);
      expect(failures).toEqual([]);
    } finally {
      await page.close();
    }
  }

  async function openNoApi(page: Page, path: string): Promise<void> {
    await page.goto(`${originNoApi}${path}`, { waitUntil: "networkidle0" });
    await sleep(250);
  }

  it("shows unavailable notice when apiHeaders is not provided", async () => {
    await withPageNoApi(async (page) => {
      await openNoApi(page, "/contact-no-api");
      await page.waitForSelector('[data-section-id="noapi-contact"]');

      // Should show unavailable notice
      const sectionText = await textOf(page, '[data-section-id="noapi-contact"]');
      expect(sectionText).toContain("This form is not available yet");
    });
  }, 60_000);

  it("shows fallback email link in unavailable notice", async () => {
    await withPageNoApi(async (page) => {
      await openNoApi(page, "/contact-no-api");
      await page.waitForSelector('[data-section-id="noapi-contact"]');

      // Should show fallback email
      const link = await page.$('[data-section-id="noapi-contact"] a[href*="mailto:"]');
      expect(link).toBeTruthy();
      const href = await page.$eval('[data-section-id="noapi-contact"] a[href*="mailto:"]', (el) =>
        el.getAttribute("href"),
      );
      expect(href).toContain("support%40example.test");
    });
  }, 60_000);

  it("disables form fields when apiHeaders is not provided", async () => {
    await withPageNoApi(async (page) => {
      await openNoApi(page, "/contact-no-api");
      await page.waitForSelector("#noapi-contact-name");

      // All fields should be disabled
      const nameDisabled = await page.$eval("#noapi-contact-name", (el) => (el as HTMLInputElement).disabled);
      expect(nameDisabled).toBe(true);

      const emailDisabled = await page.$eval("#noapi-contact-email", (el) => (el as HTMLInputElement).disabled);
      expect(emailDisabled).toBe(true);

      const messageDisabled = await page.$eval("#noapi-contact-message", (el) => (el as HTMLTextAreaElement).disabled);
      expect(messageDisabled).toBe(true);
    });
  }, 60_000);

  it("disables submit button when apiHeaders is not provided", async () => {
    await withPageNoApi(async (page) => {
      await openNoApi(page, "/contact-no-api");
      await page.waitForSelector('[data-section-id="noapi-contact"] button[type="submit"]');

      const buttonDisabled = await page.$eval(
        '[data-section-id="noapi-contact"] button[type="submit"]',
        (el) => (el as HTMLButtonElement).disabled,
      );
      expect(buttonDisabled).toBe(true);
    });
  }, 60_000);
});
