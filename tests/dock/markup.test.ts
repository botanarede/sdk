import { describe, expect, it } from "vitest";
import { createDockStore, renderDockMarkup } from "../../src/dock/index.js";

describe("renderDockMarkup", () => {
  it("renders a structure with data-dock-part and ARIA", () => {
    const html = renderDockMarkup(createDockStore().get());
    expect(html).toContain('data-dock-part="dock"');
    expect(html).toContain('data-dock-part="separator"');
    expect(html).toContain('role="separator"');
    expect(html).toContain('aria-valuemin="50"');
    expect(html).toContain('aria-valuemax="100"');
    expect(html).toContain('aria-valuenow="62"');
  });

  it("escapes text, including script markup", () => {
    const html = renderDockMarkup(createDockStore({ title: '<script>alert("x")</script>' }).get());
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&quot;x&quot;");
  });

  it("escapes ampersands and quotes in attributes", () => {
    const html = renderDockMarkup({ title: 'A & "B"' });
    expect(html).toContain("A &amp; &quot;B&quot;");
    expect(html).not.toContain('aria-label="A & "B""');
  });

  it("clamps heights before writing attributes", () => {
    expect(renderDockMarkup({ heightPct: 101 })).toContain('aria-valuenow="100"');
    expect(renderDockMarkup({ heightPct: 49 })).toContain('aria-valuenow="50"');
  });

  it("ships no style attribute", () => {
    const html = renderDockMarkup(createDockStore().get());
    expect(html).not.toContain("style=");
    expect(html).not.toContain("<style");
  });
});
