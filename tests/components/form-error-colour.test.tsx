// @vitest-environment jsdom
/** Form field error text takes its colour from the theme's `danger` token. Synthetic data only. */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { FormRenderer } from "../../src/react/form-renderer.js";
import { themeCss } from "../../src/render/theme-css.js";
import type { Declaration } from "../../src/schema/declarations.js";
import type { SiteSettings } from "../../src/schema/site-document.js";

afterEach(cleanup);

const DECLARATION: Declaration = {
  name: "message",
  description: "Message",
  input: { type: "object", properties: { note: { fieldType: "text", label: "Note" } }, required: [] },
  operation: { kind: "submit-form", table: "messages" },
  requiresConfirmation: false,
};

const site = (settings: object) => ({ colors: {}, ...settings }) as unknown as SiteSettings;

describe("form error colour", () => {
  it("reads the danger variable and keeps the default without it", () => {
    render(<FormRenderer declaration={DECLARATION} onSubmit={vi.fn()} fieldErrors={{ note: "Required" }} />);
    expect(screen.getByRole("alert").style.color).toBe("var(--cms-color-danger, #b91c1c)");
    expect(themeCss(site({}))).not.toContain("--cms-color-danger");
  });

  it("is set by the site colour and by a surface colour", () => {
    expect(themeCss(site({ colors: { danger: "#0a7a0a" } }))).toContain("--cms-color-danger:#0a7a0a");
    const surfaces = site({ theme: { surfaces: { dark: { danger: "#ffb4b4" } } } });
    expect(themeCss(surfaces, ["dark"])).toContain('[data-cms-surface="dark"]{--cms-color-danger:#ffb4b4;');
  });

  it.each(["form-renderer.tsx", "declared-form.tsx"])("%s holds no literal colour outside a token default", (file) => {
    const source = readFileSync(`src/react/${file}`, "utf8").replace(/var\(--cms-color-[\w-]+, #[0-9a-f]{6}\)/g, "");

    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/);
  });
});
