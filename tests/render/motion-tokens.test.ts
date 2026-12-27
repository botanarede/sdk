/**
 * Motion tokens: `site.theme.motion: "standard"` emits the scale, the focus ring, the rules and one reduced-motion
 * rule; `"none"` and an absent key emit nothing and leave every byte of the release as it was. Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { ThemeSchema } from "../../src/schema/index.js";
import { MOTION_SCALE, cssVariablesMotionStyle, motionCss, type MotionStylePort } from "../../src/motion/index.js";
import { renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { sha256Hex } from "../../src/render/hash.js";
import { fixture, inputFor } from "./render-helpers.js";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function withMotion(motion?: string): RenderInput {
  const document = fixture("tenant-a");
  if (motion !== undefined) document.site.theme = { ...document.site.theme, motion };
  return inputFor("tenant-a", { document });
}

function render(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new Map(result.files.map((file) => [file.path, text(file.content)]));
}

const pageStyle = (files: ReadonlyMap<string, string>) => files.get("/_cms/theme.css")!;

describe("motionCss", () => {
  it("emits the scale, the focus ring and one reduced-motion rule for standard", () => {
    const css = motionCss("standard");
    expect(css).toContain("--cms-motion-duration-fast:120ms");
    expect(css).toContain("--cms-motion-duration-base:200ms");
    expect(css).toContain("--cms-motion-duration-slow:320ms");
    expect(css).toContain("--cms-motion-ease-standard:cubic-bezier(0.2,0,0,1)");
    expect(css).toContain("--cms-motion-ease-enter:cubic-bezier(0,0,0,1)");
    expect(css).toContain("--cms-motion-ease-exit:cubic-bezier(0.3,0,1,1)");
    expect(css).toContain("--cms-focus-ring:2px solid var(--cms-color-accent)");
    expect(css.match(/@media \(prefers-reduced-motion:reduce\)/g)).toHaveLength(1);
    expect(css).toContain(
      "@media (prefers-reduced-motion:reduce){:root{--cms-motion-duration-fast:0ms;--cms-motion-duration-base:0ms;--cms-motion-duration-slow:0ms}}",
    );
  });

  it("emits nothing for none and for an absent preset", () => {
    expect(motionCss("none")).toBe("");
    expect(motionCss(undefined)).toBe("");
  });

  it("keys every rule on data-cms-motion and animates only transform, opacity and the hover properties", () => {
    const css = motionCss("standard");
    const rules = css.replace(/@media[^{]*\{:root\{[^}]*\}\}/, "").replace(/:root\{[^}]*\}/, "");
    const selectors = [...rules.matchAll(/(?:^|[}{])([^{}@]+)\{/g)].map((match) => match[1]!);
    for (const selector of selectors) expect(selector).toContain('data-cms-motion="standard"');
    const animated = [...css.matchAll(/transition-property:([^;}]+)/g)].flatMap((match) => match[1]!.split(","));
    expect(new Set(animated)).toEqual(
      new Set([
        "color",
        "background-color",
        "border-color",
        "box-shadow",
        "transform",
        "opacity",
        "overlay",
        "display",
      ]),
    );
  });

  it("covers the focus ring, hover and press, dialogs, accordion, tab panels and toast", () => {
    const css = motionCss("standard");
    expect(css).toContain(":focus-visible{outline:var(--cms-focus-ring);outline-offset:2px}");
    expect(css).toContain("transform:scale(0.98)");
    expect(css).toContain("dialog.site-sheet{transform:translateX(100%)");
    expect(css).toContain("transition-behavior:normal,allow-discrete,allow-discrete");
    expect(css).toContain("@starting-style{");
    expect(css).toContain("dialog::backdrop{opacity:0");
    expect(css).toContain("dialog:not(.site-sheet)");
    expect(css).toContain("translateY(-0.25rem)");
    expect(css).toContain('[role="tabpanel"]');
    expect(css).toContain(".cms-toast{animation-duration:var(--cms-motion-duration-base)");
  });

  it("goes through the port: a host adapter replaces the default one", () => {
    const port: MotionStylePort = {
      css: (preset, scale = MOTION_SCALE) => `/* ${preset}:${scale.duration.base} */`,
      reveal: () => "",
      pageTransition: () => "",
    };
    expect(motionCss("standard", port)).toBe("/* standard:200ms */");
    expect(cssVariablesMotionStyle.css("standard")).toBe(motionCss("standard"));
  });
});

describe("theme.motion in the schema", () => {
  it("accepts none and standard and refuses any other value", () => {
    expect(ThemeSchema.safeParse({ motion: "standard" }).success).toBe(true);
    expect(ThemeSchema.safeParse({ motion: "none" }).success).toBe(true);
    expect(ThemeSchema.safeParse({ motion: "fancy" }).success).toBe(false);
    expect(ThemeSchema.safeParse({}).success).toBe(true);
  });
});

describe("release with motion", () => {
  it("standard writes the tokens into the page style and data-cms-motion on html", () => {
    const files = render(withMotion("standard"));
    const html = files.get("/index.html")!;
    expect(pageStyle(files)).toContain("--cms-motion-duration-base:200ms");
    expect(html).toMatch(/<html lang="[^"]*" data-cms-motion="standard">/);
    expect(html).toContain('"motion":"standard"');
  });

  it("none and an absent key keep every file byte for byte", () => {
    const absent = render(withMotion());
    const none = render(withMotion("none"));
    expect([...none.keys()]).toEqual([...absent.keys()]);
    for (const [path, body] of absent)
      expect(sha256Hex(new TextEncoder().encode(none.get(path)!))).toBe(sha256Hex(new TextEncoder().encode(body)));
    const html = absent.get("/index.html")!;
    expect(html).not.toContain("data-cms-motion");
    expect(pageStyle(absent)).not.toContain("--cms-motion");
    expect(pageStyle(absent)).not.toContain("--cms-focus-ring");
  });
});
