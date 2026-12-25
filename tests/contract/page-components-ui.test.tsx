// @vitest-environment jsdom
/**
 * Behaviour of the public page components and the declared-form renderer, with a fake API client. Synthetic data.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  AlbumGrid,
  ContactTabs,
  ContactTabsAdvanced,
  EventGrid,
  FaqAccordion,
  MenuDisplay,
  formatEventDate,
} from "../../src/react/components/index.js";
import { DeclaredForm } from "../../src/react/declared-form.js";
import {
  bookableDays,
  createCmsApiClient,
  type CmsApiClient,
  type FormDefinition,
} from "../../src/client/cms-api-client.js";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

const base = { sectionId: "s1", dispatch: async () => ({ ok: true }) as never };

describe("EventGrid", () => {
  const items = [
    { id: "e1", title: "First", date: "2026-10-03T22:00:00.000Z", time: "20:00", link: "https://tickets.example/e1" },
    { id: "e2", title: "Second", date: "2026-10-10T22:00:00.000Z" },
  ];

  it("a ticket button opens a new tab and pushes one dataLayer event", () => {
    const host = window as unknown as { dataLayer?: unknown[] };
    delete host.dataLayer;
    render(createElement(EventGrid, { ...base, items, ticketLabel: "Tickets" }));
    const ticket = screen.getByText("Tickets");
    expect(ticket.getAttribute("target")).toBe("_blank");
    expect(ticket.getAttribute("rel")).toContain("noopener");
    fireEvent.click(ticket);
    expect(host.dataLayer).toEqual([{ event: "ticket_click", event_id: "e1", event_title: "First" }]);
    // An event without a link has no ticket button.
    expect(screen.getAllByText("Tickets")).toHaveLength(1);
  });

  it("formats the stored date in the configured locale and time zone", () => {
    render(createElement(EventGrid, { ...base, items: [items[0]], locale: "en-GB", timeZone: "America/Sao_Paulo" }));
    expect(screen.getByText(/03\/10\/2026/)).toBeDefined();
  });

  it.each(["America/Sao_Paulo", "Pacific/Auckland", "UTC", undefined])(
    "shows a date-only value as that calendar day in %s",
    (timeZone) => {
      expect(formatEventDate("2026-10-03", "en-GB", timeZone)).toBe("03/10/2026");
    },
  );

  it("renders a date-only value as its own day in America/Sao_Paulo, and a full instant in the zone", () => {
    render(
      createElement(EventGrid, {
        ...base,
        items: [{ id: "d1", title: "Day only", date: "2026-10-03" }],
        locale: "en-GB",
        timeZone: "America/Sao_Paulo",
      }),
    );
    expect(screen.getByText(/03\/10\/2026/)).toBeDefined();
    expect(screen.queryByText(/02\/10\/2026/)).toBeNull();
    expect(formatEventDate("2026-10-03T01:00:00.000Z", "en-GB", "America/Sao_Paulo")).toBe("02/10/2026");
  });
});

describe("MenuDisplay", () => {
  const pages = [{ front: "/menu-front.png", back: "/menu-back.png", label: "Menu" }];

  it("flips front and back, and opens/closes fullscreen by button and by Escape", () => {
    render(
      createElement(MenuDisplay, {
        ...base,
        pages,
        backLabel: "Back side",
        frontLabel: "Front side",
        fullscreenLabel: "Enlarge",
      }),
    );
    const image = () => screen.getAllByRole("img")[0].getAttribute("src");
    expect(image()).toBe("/menu-front.png");
    fireEvent.click(screen.getByText("Back side"));
    expect(image()).toBe("/menu-back.png");
    fireEvent.click(screen.getByText("Front side"));
    expect(image()).toBe("/menu-front.png");

    fireEvent.click(screen.getByText("Enlarge"));
    expect(screen.getByRole("dialog")).toBeDefined();
    fireEvent.click(screen.getByLabelText("Close"));
    expect(screen.queryByRole("dialog")).toBeNull();

    // Escape is native to <dialog> (cancel, then close); jsdom does not implement it, so dispatch what the browser fires.
    fireEvent.click(screen.getByText("Enlarge"));
    const open = screen.getByRole("dialog");
    act(() => {
      open.dispatchEvent(new Event("cancel"));
      open.dispatchEvent(new Event("close"));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("AlbumGrid", () => {
  const items = [
    { id: "b", name: "Album Two", order: 2, cover: "/b.png", link: "https://photos.example/b" },
    { id: "c", name: "Album Loose", cover: "/c.png" },
    { id: "a", name: "Album One", order: 1, cover: "/a.png", link: "https://photos.example/a", date: "2026-09-01" },
  ];

  it("renders albums by order with external links in a new tab", () => {
    const { container } = render(createElement(AlbumGrid, { ...base, items, viewLabel: "View" }));
    const ids = [...container.querySelectorAll("[data-album-id]")].map((n) => n.getAttribute("data-album-id"));
    expect(ids).toEqual(["a", "b", "c"]);
    const links = screen.getAllByText("View");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["https://photos.example/a", "https://photos.example/b"]);
    expect(
      links.every((l) => l.getAttribute("target") === "_blank" && l.getAttribute("rel")?.includes("noopener")),
    ).toBe(true);
  });

  it("the preview modal closes by button, backdrop and Escape, not by a click inside", () => {
    render(createElement(AlbumGrid, { ...base, items }));
    const open = () => fireEvent.click(screen.getAllByText("Preview")[0]);

    open();
    const dialog = screen.getByRole("dialog", { name: "Album One" });
    fireEvent.click(within(dialog).getByRole("img"));
    expect(screen.queryByRole("dialog")).not.toBeNull();
    fireEvent.click(screen.getByLabelText("Close"));
    expect(screen.queryByRole("dialog")).toBeNull();

    // A click on the dialog element itself is a click on its backdrop (jsdom reports a zero-size box).
    open();
    fireEvent.click(screen.getByRole("dialog", { name: "Album One" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    open();
    const escaped = screen.getByRole("dialog", { name: "Album One" });
    act(() => {
      escaped.dispatchEvent(new Event("cancel"));
      escaped.dispatchEvent(new Event("close"));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("FaqAccordion", () => {
  const items = [
    { question: "Question one?", answer: "Answer one." },
    { question: "Question two?", answer: "Answer <two>." },
  ];

  it("expands and collapses each item independently", () => {
    render(createElement(FaqAccordion, { ...base, items }));
    const [q1, q2] = screen.getAllByRole("button");
    const panel1 = document.getElementById(q1.getAttribute("aria-controls") ?? "");
    expect(q1.getAttribute("aria-expanded")).toBe("false");
    expect(panel1?.hidden).toBe(true);
    fireEvent.click(q1);
    fireEvent.click(q2);
    expect(q1.getAttribute("aria-expanded")).toBe("true");
    expect(q2.getAttribute("aria-expanded")).toBe("true");
    expect(panel1?.hidden).toBe(false);
    fireEvent.click(q1);
    expect(q1.getAttribute("aria-expanded")).toBe("false");
  });

  it("emits FAQPage JSON-LD with the same questions, script-safe", () => {
    const { container } = render(createElement(FaqAccordion, { ...base, items }));
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script?.innerHTML).not.toContain("<two>");
    const data = JSON.parse(script?.textContent ?? "{}") as { "@type": string; mainEntity: { name: string }[] };
    expect(data["@type"]).toBe("FAQPage");
    expect(data.mainEntity.map((q) => q.name)).toEqual(["Question one?", "Question two?"]);
  });
});

describe("ContactTabs", () => {
  const renderSections = (sections: unknown): ReactNode =>
    createElement(
      "div",
      null,
      ...(sections as { id: string; props: { text: string; dirty?: boolean } }[]).map((s) =>
        createElement("form", { key: s.id, "data-dirty": s.props.dirty ? "true" : "false" }, s.props.text),
      ),
    );
  const tabs = [
    { id: "contact", label: "Contact", sections: [{ id: "c", type: "X", props: { text: "Contact panel" } }] },
    {
      id: "guest-list",
      label: "Guest list",
      sections: [{ id: "g", type: "X", props: { text: "Guest panel", dirty: true } }],
    },
    { id: "faq", label: "FAQ", sections: [{ id: "f", type: "X", props: { text: "FAQ panel" } }] },
  ];

  it("the URL hash selects the tab, on load and on change", () => {
    window.history.replaceState(null, "", "/#faq");
    render(createElement(ContactTabs, { ...base, tabs, renderSections }));
    expect(screen.getByText("FAQ panel")).toBeDefined();
    act(() => {
      window.history.replaceState(null, "", "/#guest-list");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByText("Guest panel")).toBeDefined();
  });

  it("switching tabs updates the hash; leaving a dirty form asks and can be cancelled", () => {
    render(createElement(ContactTabs, { ...base, tabs, renderSections, leaveMessage: "Leave?" }));
    fireEvent.click(screen.getByText("Guest list"));
    expect(window.location.hash).toBe("#guest-list");

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByText("Contact"));
    expect(confirm).toHaveBeenCalledWith("Leave?");
    expect(screen.getByText("Guest panel")).toBeDefined();

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByText("Contact"));
    expect(screen.getByText("Contact panel")).toBeDefined();
  });
});

describe("ContactTabsAdvanced", () => {
  const renderSections = (sections: unknown): ReactNode =>
    createElement(
      "div",
      null,
      ...(sections as { id: string; props: { text: string; dirty?: boolean } }[]).map((s) =>
        createElement("form", { key: s.id, "data-dirty": s.props.dirty ? "true" : "false" }, s.props.text),
      ),
    );
  const tabs = [
    { id: "contact", label: "Contact", sections: [{ id: "c", type: "X", props: { text: "Contact panel" } }] },
    {
      id: "guest-list",
      label: "Guest list",
      sections: [{ id: "g", type: "X", props: { text: "Guest panel", dirty: true } }],
    },
    { id: "faq", label: "FAQ", sections: [{ id: "f", type: "X", props: { text: "FAQ panel" } }] },
  ];

  it("renders the active tab's sections through the host renderer", () => {
    render(createElement(ContactTabsAdvanced, { ...base, tabs, renderSections }));
    expect(screen.getByText("Contact panel")).toBeDefined();
    fireEvent.click(screen.getByText("FAQ"));
    expect(screen.getByText("FAQ panel")).toBeDefined();
  });
});

describe("bookableDays", () => {
  it("keeps allowed weekdays and drops blocked dates", () => {
    // 2026-10-01 is a Thursday.
    const days = bookableDays({ weekdays: [6, 0], blockedDates: ["2026-10-10"] }, new Date(2026, 9, 1), 14);
    expect(days).toEqual(["2026-10-03", "2026-10-04", "2026-10-11"]);
  });
});

describe("createCmsApiClient", () => {
  it("sends the attestation header and maps submit results", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.endsWith("/submit"))
        return new Response(JSON.stringify({ errors: [{ field: "name", message: "Too short" }] }), { status: 400 });
      return new Response(JSON.stringify({ content: [{ id: "x" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = createCmsApiClient({
      baseUrl: "http://site.localhost:4100/",
      headerNames: { attestation: "x-test-attestation", tenantHost: "x-test-tenant" },
      attestation: async () => "token",
      fetchFn,
    });

    expect(await client.getItems("events")).toEqual([{ id: "x" }]);
    expect(await client.submitForm("contact", { name: "A" })).toEqual({
      kind: "invalid",
      errors: [{ field: "name", message: "Too short" }],
    });
    expect(calls[0].url).toBe("http://site.localhost:4100/api/tables/get-items");
    expect((calls[0].init.headers as Record<string, string>)["x-test-attestation"]).toBe("token");
  });
});

describe("DeclaredForm", () => {
  const bookingDefinition: FormDefinition = {
    name: "booking",
    description: "Book a table",
    requiresConfirmation: false,
    input: {
      type: "object",
      properties: {
        name: { fieldType: "text", label: "Name" },
        guests: { fieldType: "number", label: "Guests", minimum: 5, maximum: 20 },
        date: { fieldType: "date", label: "Day" },
        time: { fieldType: "select", label: "Time" },
        notes: { fieldType: "textarea", label: "Notes" },
      },
      required: ["name", "guests", "date", "time"],
    },
    booking: {
      dateField: "date",
      slotField: "time",
      weekdays: [6],
      slots: ["12:00", "13:00"],
      blockedDates: ["2026-10-10"],
    },
    options: {},
  };

  function fakeApi(
    definition: FormDefinition,
    submit: CmsApiClient["submitForm"] = async () => ({ kind: "submitted", id: "new" }),
  ) {
    return {
      formDefinition: vi.fn(async () => definition),
      availability: vi.fn(async (_name: string, date: string) => ({
        date,
        slots: [
          { slot: "12:00", remaining: 0 },
          { slot: "13:00", remaining: 3 },
        ],
      })),
      submitForm: vi.fn(submit),
    };
  }

  it("renders fields in declaration order with required marks", async () => {
    render(
      createElement(DeclaredForm, { name: "booking", api: fakeApi(bookingDefinition), today: new Date(2026, 9, 1) }),
    );
    const form = await screen.findByRole("form", { name: "Book a table" });
    expect([...form.querySelectorAll("[data-field]")].map((n) => n.getAttribute("data-field"))).toEqual([
      "name",
      "guests",
      "date",
      "time",
      "notes",
    ]);
    expect(within(form).getByText("Name").textContent).toBe("Name *");
    expect(within(form).getByText("Notes").textContent).toBe("Notes");
  });

  it("offers only bookable days and marks a full slot unavailable", async () => {
    const api = fakeApi(bookingDefinition);
    render(
      createElement(DeclaredForm, {
        name: "booking",
        api,
        today: new Date(2026, 9, 1),
        bookingWindowDays: 21,
        fullLabel: "full",
      }),
    );
    const day = (await screen.findByLabelText(/Day/)) as HTMLSelectElement;
    const dayValues = [...day.options].map((o) => o.value).filter(Boolean);
    expect(dayValues).toEqual(["2026-10-03", "2026-10-17"]);

    fireEvent.change(day, { target: { value: "2026-10-03" } });
    await waitFor(() => expect(api.availability).toHaveBeenCalledWith("booking", "2026-10-03"));
    const time = screen.getByLabelText(/Time/) as HTMLSelectElement;
    await waitFor(() => expect([...time.options].find((o) => o.value === "12:00")?.disabled).toBe(true));
    expect([...time.options].find((o) => o.value === "12:00")?.textContent).toBe("12:00 (full)");
    expect([...time.options].find((o) => o.value === "13:00")?.disabled).toBe(false);
  });

  it("appends a suggestion tag to notes, marks the form dirty, shows API field errors, then success", async () => {
    let attempt = 0;
    const api = fakeApi(bookingDefinition, async () =>
      ++attempt === 1
        ? { kind: "invalid", errors: [{ field: "guests", message: "Between 5 and 20" }] }
        : { kind: "submitted", id: "new" },
    );
    render(
      createElement(DeclaredForm, {
        name: "booking",
        api,
        today: new Date(2026, 9, 1),
        suggestions: { notes: ["Birthday", "Window"] },
        successMessage: "Thanks!",
      }),
    );
    const form = await screen.findByRole("form");
    expect(form.getAttribute("data-dirty")).toBe("false");
    fireEvent.click(screen.getByText("Birthday"));
    fireEvent.click(screen.getByText("Window"));
    expect((screen.getByLabelText(/Notes/) as HTMLTextAreaElement).value).toBe("Birthday Window");
    expect(form.getAttribute("data-dirty")).toBe("true");

    fireEvent.change(screen.getByLabelText(/Guests/), { target: { value: "4" } });
    fireEvent.submit(form);
    expect(await screen.findByText("Between 5 and 20")).toBeDefined();
    expect(api.submitForm).toHaveBeenLastCalledWith("booking", { guests: 4, notes: "Birthday Window" });

    fireEvent.submit(form);
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Thanks!");
    expect(screen.queryByText("Between 5 and 20")).toBeNull();
    expect((screen.getByLabelText(/Notes/) as HTMLTextAreaElement).value).toBe("");
  });

  it("a reference field lists exactly the options the API returned", async () => {
    const definition: FormDefinition = {
      name: "guest-list",
      description: "Guest list",
      requiresConfirmation: false,
      input: { type: "object", properties: { event: { fieldType: "select", label: "Event" } }, required: ["event"] },
      options: {
        event: [
          { value: "e1", label: "First" },
          { value: "e2", label: "Second" },
        ],
      },
    };
    render(createElement(DeclaredForm, { name: "guest-list", api: fakeApi(definition) }));
    const select = (await screen.findByLabelText(/Event/)) as HTMLSelectElement;
    expect([...select.options].filter((o) => o.value).map((o) => [o.value, o.textContent])).toEqual([
      ["e1", "First"],
      ["e2", "Second"],
    ]);
  });
});
