// @vitest-environment jsdom
/**
 * Tests for FormRenderer: renders every declared
 * field type with label/required/order, and reads the same declaration
 * shape the API executor validates against.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { FormRenderer } from "../../src/react/form-renderer.js";
import type { Declaration } from "../../src/schema/declarations.js";

afterEach(() => {
  cleanup();
});

const DECLARATION: Declaration = {
  name: "reservation",
  description: "Lunch reservation",
  input: {
    type: "object",
    properties: {
      guestName: { fieldType: "text", label: "Guest name" },
      notes: { fieldType: "textarea", label: "Notes" },
      partySize: { fieldType: "number", label: "Party size" },
      date: { fieldType: "date", label: "Date" },
      time: { fieldType: "time", label: "Time" },
      table: { fieldType: "select", label: "Table", options: ["window", "patio"] },
      newsletter: { fieldType: "switch", label: "Newsletter" },
    },
    required: ["guestName"],
  },
  operation: { kind: "submit-form", table: "reservations" },
  requiresConfirmation: false,
};

describe("FormRenderer", () => {
  it("renders every supported field type with its label", () => {
    render(<FormRenderer declaration={DECLARATION} onSubmit={vi.fn()} />);
    expect(screen.getByLabelText(/Guest name/)).toBeTruthy();
    expect(screen.getByLabelText(/Notes/)).toBeTruthy();
    expect(screen.getByLabelText(/Party size/)).toBeTruthy();
    expect(screen.getByLabelText(/Date/)).toBeTruthy();
    expect(screen.getByLabelText(/Time/)).toBeTruthy();
    expect(screen.getByLabelText(/Table/)).toBeTruthy();
    expect(screen.getByLabelText(/Newsletter/)).toBeTruthy();
  });

  it("renders fields in declaration order", () => {
    const { container } = render(<FormRenderer declaration={DECLARATION} onSubmit={vi.fn()} />);
    const fieldDivs = container.querySelectorAll("[data-field]");
    const order = Array.from(fieldDivs).map((el) => el.getAttribute("data-field"));
    expect(order).toEqual(["guestName", "notes", "partySize", "date", "time", "table", "newsletter"]);
  });

  it("marks a required field with a visible marker", () => {
    const { container } = render(<FormRenderer declaration={DECLARATION} onSubmit={vi.fn()} />);
    const guestNameField = container.querySelector('[data-field="guestName"]');
    expect(guestNameField?.textContent).toContain("*");
    const notesField = container.querySelector('[data-field="notes"]');
    expect(notesField?.textContent).not.toContain("*");
  });

  it("calls onSubmit with the collected field values", () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<FormRenderer declaration={DECLARATION} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(/Guest name/), { target: { value: "Ana" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ guestName: "Ana" }));
  });

  it("shows a field-level error message from fieldErrors", () => {
    render(
      <FormRenderer
        declaration={DECLARATION}
        onSubmit={vi.fn()}
        fieldErrors={{ guestName: "Guest name is required" }}
      />,
    );
    expect(screen.getByText("Guest name is required")).toBeTruthy();
  });

  it("disables the submit button while isSubmitting", () => {
    render(<FormRenderer declaration={DECLARATION} onSubmit={vi.fn()} isSubmitting />);
    expect((screen.getByRole("button", { name: "Submit" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("select field renders exactly the declared options", () => {
    render(<FormRenderer declaration={DECLARATION} onSubmit={vi.fn()} />);
    const select = screen.getByLabelText(/Table/) as HTMLSelectElement;
    const optionValues = Array.from(select.options)
      .map((o) => o.value)
      .filter((v) => v !== "");
    expect(optionValues).toEqual(["window", "patio"]);
  });
});

describe("FormRenderer image preview", () => {
  const REF = `/api/uploads/${"e".repeat(64)}.png`;
  const IMAGE_FORM: Declaration = {
    name: "photo",
    description: "Photo",
    input: { type: "object", properties: { cover: { fieldType: "image", label: "Cover" } }, required: [] },
    operation: { kind: "submit-form", table: "photos" },
    requiresConfirmation: false,
  };
  const renderWith = (value: string | undefined, extras: Record<string, unknown> = {}) =>
    render(
      <FormRenderer
        declaration={IMAGE_FORM}
        onSubmit={vi.fn()}
        initialValues={value === undefined ? {} : { cover: value }}
        fieldExtras={{ cover: extras }}
      />,
    );

  it("shows a private reference through previewSrc and revokes the object URL on unmount", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const previewSrc = vi.fn(async () => "blob:preview-1");
    const { container, unmount } = renderWith(REF, { previewSrc });
    await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:preview-1"));
    expect(previewSrc).toHaveBeenCalledWith(REF);
    expect(previewSrc).toHaveBeenCalledTimes(1);
    unmount();
    expect(revoke).toHaveBeenCalledWith("blob:preview-1");
    revoke.mockRestore();
  });

  it("renders no <img> for a private reference without previewSrc", () => {
    const { container } = renderWith(REF);
    expect(container.querySelector("img")).toBeNull();
  });

  it("renders no <img> when previewSrc cannot read the reference", async () => {
    const previewSrc = vi.fn(async () => null);
    const { container } = renderWith(REF, { previewSrc });
    await waitFor(() => expect(previewSrc).toHaveBeenCalled());
    expect(container.querySelector("img")).toBeNull();
  });

  it.each([["https://cdn.example.test/a.png"], ["data:image/png;base64,AAAA"], ["blob:http://localhost/abc"]])(
    "renders %s directly, as before",
    (value) => {
      const previewSrc = vi.fn();
      const { container } = renderWith(value, { previewSrc });
      expect(container.querySelector("img")?.getAttribute("src")).toBe(value);
      expect(previewSrc).not.toHaveBeenCalled();
    },
  );

  it.each([["http://cdn.example.test/a.png"], ["javascript:alert(1)"], ["/other/path.png"], ["gs://bucket/a.png"]])(
    "renders no <img> for %s",
    (value) => {
      const previewSrc = vi.fn();
      const { container } = renderWith(value, { previewSrc });
      expect(container.querySelector("img")).toBeNull();
      expect(previewSrc).not.toHaveBeenCalled();
    },
  );

  it("fills the field with the returned url after an upload and previews it", async () => {
    const onFile = vi.fn(async () => REF);
    const previewSrc = vi.fn(async () => "blob:preview-2");
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <FormRenderer declaration={IMAGE_FORM} onSubmit={onSubmit} fieldExtras={{ cover: { onFile, previewSrc } }} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([1])], "x.png", { type: "image/png" })] } });
    await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:preview-2"));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ cover: REF }));
  });

  it("handles a rejected upload without replacing the existing field value", async () => {
    const onFile = vi.fn(async () => {
      throw new Error("upload failed");
    });
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <FormRenderer
        declaration={IMAGE_FORM}
        onSubmit={onSubmit}
        initialValues={{ cover: REF }}
        fieldExtras={{ cover: { onFile } }}
      />,
    );
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [new File(["x"], "x.png")] },
    });
    await waitFor(() => expect(onFile).toHaveBeenCalledOnce());
    await Promise.resolve();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ cover: REF }));
  });

  it("applies only the latest upload and preserves edits made while it was pending", async () => {
    let finishFirst!: (value: string) => void;
    let finishSecond!: (value: string) => void;
    const first = new Promise<string>((resolve) => {
      finishFirst = resolve;
    });
    const second = new Promise<string>((resolve) => {
      finishSecond = resolve;
    });
    const onFile = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onValuesChange = vi.fn();
    const declaration: Declaration = {
      ...IMAGE_FORM,
      input: {
        ...IMAGE_FORM.input,
        properties: { ...IMAGE_FORM.input.properties, title: { fieldType: "text", label: "Title" } },
      },
    };
    render(
      <FormRenderer
        declaration={declaration}
        onSubmit={onSubmit}
        onValuesChange={onValuesChange}
        fieldExtras={{ cover: { onFile } }}
      />,
    );
    const input = screen.getByLabelText("Cover") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["a"], "a.png")] } });
    fireEvent.change(input, { target: { files: [new File(["b"], "b.png")] } });
    expect(onFile).toHaveBeenCalledTimes(2);
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Edited while uploading" } });
    await act(async () => {
      finishSecond("https://example.test/new.png");
      await second;
    });
    await act(async () => {
      finishFirst("https://example.test/old.png");
      await first;
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ cover: "https://example.test/new.png", title: "Edited while uploading" }),
    );
    expect(onValuesChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ cover: "https://example.test/new.png", title: "Edited while uploading" }),
    );
  });

  it("ignores a synchronous upload throw and retains the existing value", () => {
    const onFile = vi.fn(() => {
      throw new Error("upload failed");
    });
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <FormRenderer
        declaration={IMAGE_FORM}
        onSubmit={onSubmit}
        initialValues={{ cover: REF }}
        fieldExtras={{ cover: { onFile } }}
      />,
    );
    fireEvent.change(screen.getByLabelText("Cover"), { target: { files: [new File(["x"], "x.png")] } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ cover: REF }));
  });
});
