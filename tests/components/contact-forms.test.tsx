// @vitest-environment jsdom
/**
 * ContactSection and ContactSectionConnected: the form is the declared one, drawn by `DeclaredForm` and submitted
 * through the client; a page without an API shows the contact links and no form. Synthetic declaration.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ContactSection } from "../../src/react/components/contact-section.js";
import { ContactSectionConnected } from "../../src/react/components/contact-section-connected.js";
import type { ContactFormRenderer } from "../../src/react/components/helpers.js";
import { DeclaredForm } from "../../src/react/declared-form.js";
import { createCmsApiClient, type CmsApiClient, type FormDefinition } from "../../src/client/cms-api-client.js";
import { pageApi } from "../../src/render/browser/page-api.js";
import type { ToastPort } from "../../src/behaviors/toast-region.js";
import type { BehaviorDispatchResult, BehaviorPayload } from "../../src/behaviors/index.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const DEFINITION: FormDefinition = {
  name: "contact",
  description: "Contact form",
  input: {
    type: "object",
    properties: {
      name: { fieldType: "text", label: "Your name", maxLength: 80 },
      email: { fieldType: "text", format: "email", label: "Your email" },
      message: { fieldType: "textarea", label: "Your message", maxLength: 500 },
    },
    required: ["name", "message"],
  },
  requiresConfirmation: false,
  options: {},
};

/** A stored document's deprecated field list: render must ignore it. */
const STORED_FIELDS = [{ name: "legacy", label: "Legacy field", type: "text" }];

const HEADERS = { attestation: "x-test-attestation", tenantHost: "x-test-tenant-host" };

interface Call {
  readonly url: string;
  readonly init: RequestInit;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function fakeFetch(submit: () => Response | Promise<Response> = () => json(201, { id: "sub-1" })) {
  const calls: Call[] = [];
  const fetchFn = (async (url: unknown, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return init.method === "POST" ? submit() : json(200, DEFINITION);
  }) as typeof fetch;
  return { calls, fetchFn, posts: () => calls.filter((call) => call.init.method === "POST") };
}

function client(fetchFn: typeof fetch): CmsApiClient {
  return createCmsApiClient({
    baseUrl: "https://tenant-a.example",
    headerNames: HEADERS,
    attestation: async () => "local-browser",
    fetchFn,
  });
}

const renderFormWith =
  (api: CmsApiClient): ContactFormRenderer =>
  (request) => <DeclaredForm {...request} api={api} />;

function toastPort(): ToastPort & { calls: { message: string; severity?: string }[] } {
  const calls: { message: string; severity?: string }[] = [];
  return {
    calls,
    show: vi.fn((input) => {
      calls.push({ message: input.message, severity: input.severity });
      return `toast-${calls.length}`;
    }),
    dismiss: vi.fn(),
    dismissAll: vi.fn(),
  };
}

const dispatch = (): ((payload: BehaviorPayload) => Promise<BehaviorDispatchResult>) =>
  vi.fn().mockResolvedValue({ ok: true, kind: "toast" });

const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: RegExp, value: string) => fireEvent.change(field(label), { target: { value } });
const send = (label = "Send") => fireEvent.click(screen.getByRole("button", { name: label }));

describe.each([
  ["ContactSection", ContactSection, "contact-section.tsx"],
  ["ContactSectionConnected", ContactSectionConnected, "contact-section-connected.tsx"],
] as const)("%s", (_name, Section, file) => {
  const mount = (renderForm: ContactFormRenderer | undefined, props: Record<string, unknown> = {}) =>
    render(<Section sectionId="contact" dispatch={dispatch()} renderForm={renderForm} {...props} />);

  it("draws the declared form and ignores the stored field list", async () => {
    const { fetchFn, calls } = fakeFetch();
    mount(renderFormWith(client(fetchFn)), { heading: "Say hello", fields: STORED_FIELDS });

    await screen.findByLabelText(/Your name/);
    expect(calls[0]?.url).toBe("https://tenant-a.example/api/forms/contact");
    expect(field(/Your name/).id).toBe("contact-name");
    expect(field(/Your name/).getAttribute("aria-required")).toBe("true");
    expect(field(/Your name/).getAttribute("maxlength")).toBe("80");
    expect(field(/Your email/).hasAttribute("aria-required")).toBe(false);
    expect(field(/Your message/).getAttribute("maxlength")).toBe("500");
    expect(screen.queryByLabelText(/Legacy field/)).toBeNull();
  });

  it("asks for the declaration its form prop names", async () => {
    const { fetchFn, calls } = fakeFetch();
    mount(renderFormWith(client(fetchFn)), { form: "enquiry" });

    await waitFor(() => expect(calls[0]?.url).toBe("https://tenant-a.example/api/forms/enquiry"));
  });

  it("submits through the client with the attestation header, then toasts and clears", async () => {
    const api = fakeFetch();
    const toast = toastPort();
    mount(renderFormWith(client(api.fetchFn)), { toast, successMessage: "Message sent!" });

    await screen.findByLabelText(/Your name/);
    type(/Your name/, "Ada");
    type(/Your message/, "Hello");
    send();

    await waitFor(() => expect(toast.calls).toEqual([{ message: "Message sent!", severity: "success" }]));
    expect(api.posts()).toHaveLength(1);
    const post = api.posts()[0]!;
    expect(post.url).toBe("https://tenant-a.example/api/forms/contact/submit");
    expect((post.init.headers as Record<string, string>)[HEADERS.attestation]).toBe("local-browser");
    expect(JSON.parse(String(post.init.body))).toEqual({ input: { name: "Ada", message: "Hello" } });
    expect(field(/Your name/).value).toBe("");
  });

  it("ignores a second submit while one is pending", async () => {
    let finish: (response: Response) => void = () => undefined;
    const api = fakeFetch(() => new Promise<Response>((done) => (finish = done)));
    mount(renderFormWith(client(api.fetchFn)), { toast: toastPort() });

    await screen.findByLabelText(/Your name/);
    type(/Your name/, "Ada");
    send();
    send("Sending…");
    await waitFor(() => expect(api.posts()).toHaveLength(1));
    finish(json(201, { id: "sub-1" }));
    await screen.findByRole("button", { name: "Send" });
    expect(api.posts()).toHaveLength(1);
  });

  it("marks and focuses the invalid field and keeps the input", async () => {
    const api = fakeFetch(() => json(400, { errors: [{ field: "email", message: "Invalid email" }] }));
    const toast = toastPort();
    mount(renderFormWith(client(api.fetchFn)), { toast });

    await screen.findByLabelText(/Your name/);
    type(/Your name/, "Ada");
    type(/Your email/, "nope");
    send();

    await waitFor(() => expect(field(/Your email/).getAttribute("aria-invalid")).toBe("true"));
    expect(field(/Your email/).getAttribute("aria-describedby")).toBe("contact-email-error");
    expect(document.activeElement).toBe(field(/Your email/));
    expect(field(/Your name/).value).toBe("Ada");
    expect(toast.calls).toEqual([{ message: "Please fix: Invalid email", severity: "warning" }]);
  });

  it("shows the failureMessage prop and keeps the input on a failed submit", async () => {
    const api = fakeFetch(() => json(500, { message: "Server error" }));
    const toast = toastPort();
    mount(renderFormWith(client(api.fetchFn)), { toast, failureMessage: "Try again later." });

    await screen.findByLabelText(/Your name/);
    type(/Your name/, "Ada");
    send();

    expect((await screen.findByRole("alert")).textContent).toBe("Try again later.");
    expect(toast.calls).toEqual([{ message: "Try again later.", severity: "error" }]);
    expect(field(/Your name/).value).toBe("Ada");
  });

  it("shows a retryable message when no token is issued, and sends on the next attempt", async () => {
    const api = fakeFetch();
    vi.stubGlobal("fetch", api.fetchFn);
    let writes = 0;
    const page = pageApi(
      {
        apiHeaders: HEADERS,
        attestation: { provider: "app-check", siteKey: "s", apiKey: "k", projectId: "proj-a1", appId: "a" },
      },
      { origin: "https://tenant-a.example", hostname: "tenant-a.example" },
      async () => ({
        createAppCheckAttestation: () => ({
          id: "fake",
          contractVersion: 1,
          token: async ({ kind }) =>
            kind === "write" && ++writes === 1
              ? { ok: false as const, reason: "token_failed" as const }
              : { ok: true as const, token: `token-${kind}` },
        }),
      }),
    );
    mount(renderFormWith(page), { toast: toastPort() });

    await screen.findByLabelText(/Your name/);
    type(/Your name/, "Ada");
    send();

    expect((await screen.findByRole("alert")).textContent).toBe("The form could not be sent");
    expect(api.posts()).toHaveLength(0);
    expect(field(/Your name/).value).toBe("Ada");

    send();
    await screen.findByRole("status");
    expect(api.posts()).toHaveLength(1);
    expect((api.posts()[0]!.init.headers as Record<string, string>)[HEADERS.attestation]).toBe("token-write");
  });

  it("offers a retry when no token is issued while the form loads", async () => {
    const api = fakeFetch();
    vi.stubGlobal("fetch", api.fetchFn);
    let reads = 0;
    const page = pageApi(
      {
        apiHeaders: HEADERS,
        attestation: { provider: "app-check", siteKey: "s", apiKey: "k", projectId: "proj-a1", appId: "a" },
      },
      { origin: "https://tenant-a.example", hostname: "tenant-a.example" },
      async () => ({
        createAppCheckAttestation: () => ({
          id: "fake",
          contractVersion: 1,
          token: async () =>
            ++reads === 1
              ? { ok: false as const, reason: "token_failed" as const }
              : { ok: true as const, token: "token-read" },
        }),
      }),
    );
    mount(renderFormWith(page));

    expect((await screen.findByRole("alert")).textContent).toBe("The form could not be loaded");
    expect(api.calls).toHaveLength(0);

    send();

    await screen.findByLabelText(/Your name/);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(api.calls).toHaveLength(1);
  });

  it("shows the contact links and no form without a form renderer", () => {
    const { container } = mount(undefined, {
      form: "contact",
      fields: STORED_FIELDS,
      email: "hello@tenant-a.example",
    });

    expect(screen.getByRole("link").getAttribute("href")).toBe("mailto:hello@tenant-a.example");
    expect(container.querySelector("form, input, textarea, button")).toBeNull();
  });

  it("says nothing is configured without links or a form renderer", () => {
    mount(undefined, { fields: STORED_FIELDS });

    expect(screen.getByText("No contact information configured.")).toBeTruthy();
  });

  it("builds no FormData and owns no field list", () => {
    const source = readFileSync(resolve("src/react/components", file), "utf8");

    expect(source).not.toMatch(/FormData|props\.fields|<input|"textarea"/);
  });
});
