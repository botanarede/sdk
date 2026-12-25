/**
 * Section reveal and page transitions: `reveal: "fade" | "rise"` on a section, with `site.theme.motion: "standard"`,
 * wraps it in `data-cms-reveal` and emits one guarded view-timeline rule per used value, plus one `@view-transition`
 * rule for the whole site. Motion `none` or absent emits nothing; a release with no `reveal` and no motion keeps
 * its bytes. Synthetic data only.
 */
import { describe, expect, it } from "vitest";
import { SectionSchema } from "../../src/schema/index.js";
import { resolve } from "../../src/resolution/index.js";
import {
  MOTION_SCALE,
  cssVariablesMotionStyle,
  pageTransitionCss,
  revealCss,
  type MotionStylePort,
} from "../../src/motion/index.js";
import { renderRelease, type RenderInput } from "../../src/react/render/index.js";
import { fixture, inputFor } from "./render-helpers.js";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

function withReveal(motion: string | undefined, reveals: Record<string, string>): RenderInput {
  const document = fixture("tenant-a");
  if (motion !== undefined) document.site.theme = { ...document.site.theme, motion };
  const home = document.tenant.pages.find((page: { route: string }) => page.route === "/");
  for (const section of home.sections) if (reveals[section.id]) section.reveal = reveals[section.id];
  return inputFor("tenant-a", { document });
}

function render(input: RenderInput) {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return new Map(result.files.map((file) => [file.path, text(file.content)]));
}

const pageStyle = (html: string) => /<style>(:root[^<]*)<\/style>/.exec(html)![1]!;
const SUPPORTS = "@supports (animation-timeline:view())";
const NO_PREFERENCE = "@media (prefers-reduced-motion:no-preference)";

describe("revealCss", () => {
  it("emits one guarded rule and keyframes for each used value, nothing for none used", () => {
    expect(revealCss([])).toBe("");
    const fade = revealCss(["fade"]);
    expect(fade).toContain('[data-cms-reveal="fade"]');
    expect(fade).not.toContain('[data-cms-reveal="rise"]');
    expect(fade).toContain("@keyframes cms-reveal-fade{from{opacity:0}}");
    expect(fade).toContain("animation-timeline:view()");
    expect(fade).toContain("animation-timing-function:var(--cms-motion-ease-enter)");
    const rise = revealCss(["rise"]);
    expect(rise).toContain("@keyframes cms-reveal-rise{from{opacity:0;transform:translateY(1rem)}}");
    const both = revealCss(["rise", "fade", "fade"]);
    expect(both.match(/@keyframes/g)).toHaveLength(2);
    expect(both.indexOf("cms-reveal-fade")).toBeLessThan(both.indexOf("cms-reveal-rise"));
  });

  it("never sets opacity:0 outside the guarded block, and print turns the animation off", () => {
    const css = revealCss(["fade", "rise"]);
    expect(css.startsWith(`${NO_PREFERENCE}{${SUPPORTS}{`)).toBe(true);
    expect(css.endsWith("}}")).toBe(true);
    const outside = css
      .slice(`${NO_PREFERENCE}{${SUPPORTS}{`.length - 0)
      .replace(/@keyframes[^{]*\{from\{[^}]*\}\}/g, "");
    expect(outside).not.toContain("opacity:0");
    expect(css).toContain('@media print{html[data-cms-motion="standard"] [data-cms-reveal]{animation:none}}');
  });

  it("goes through the port", () => {
    const port: MotionStylePort = {
      css: () => "",
      reveal: (values) => `/* ${values.join(",")} */`,
      pageTransition: () => "/* transition */",
    };
    expect(revealCss(["fade", "rise"], port)).toBe("/* fade,rise */");
    expect(pageTransitionCss(port)).toBe("/* transition */");
    expect(cssVariablesMotionStyle.reveal(["fade"])).toBe(revealCss(["fade"]));
    expect(MOTION_SCALE.easing.enter).toBe("cubic-bezier(0,0,0,1)");
  });
});

describe("pageTransitionCss", () => {
  it("is one @view-transition rule under no-preference", () => {
    const css = pageTransitionCss();
    expect(css).toContain(`${NO_PREFERENCE}{@view-transition{navigation:auto}`);
    expect(css.match(/@view-transition/g)).toHaveLength(1);
  });
});

describe("reveal in the schema and the plan", () => {
  it("accepts none, fade and rise and refuses any other value", () => {
    const base = { id: "s", type: "MarkdownPage" };
    for (const reveal of ["none", "fade", "rise"])
      expect(SectionSchema.safeParse({ ...base, reveal }).success).toBe(true);
    expect(SectionSchema.safeParse({ ...base, reveal: "spin" }).success).toBe(false);
    expect(SectionSchema.safeParse(base).success).toBe(true);
  });

  it("the plan carries reveal for fade and rise only", () => {
    const document = withReveal("standard", { hero: "fade", "featured-offer": "none" }).document as any;
    const instances = resolve(document.tenant, "/").slots.flatMap((slot) => slot.instances);
    expect(instances.find((instance) => instance.sectionId === "hero")!.reveal).toBe("fade");
    expect("reveal" in instances.find((instance) => instance.sectionId === "featured-offer")!).toBe(false);
  });
});

describe("release with reveal", () => {
  it("standard wraps the section, emits the used rule and the page transition on every page", () => {
    const files = render(withReveal("standard", { hero: "fade" }));
    const home = files.get("/index.html")!;
    expect(home).toMatch(/<div data-cms-reveal="fade"><[^>]*data-section-id="hero"/);
    expect(home.match(/<div data-cms-reveal="/g)).toHaveLength(1);
    const style = pageStyle(home);
    expect(style).toContain('[data-cms-reveal="fade"]');
    expect(style).not.toContain('[data-cms-reveal="rise"]');
    expect(style).toContain("@view-transition{navigation:auto}");
    for (const [path, html] of files)
      if (path.endsWith(".html")) expect(pageStyle(html)).toContain("@view-transition{navigation:auto}");
  });

  it("emits the rule of each used value and one wrapper per section, next to a surface", () => {
    const input = withReveal("standard", { hero: "fade", "featured-offer": "rise" });
    const document = input.document as any;
    const lunch = document.tenant.pages[0].sections.find((s: { id: string }) => s.id === "featured-offer");
    lunch.surface = "dark";
    document.site.theme.surfaces = { dark: { bg: "#111111" } };
    const home = render(input).get("/index.html")!;
    expect(home).toContain('<div data-cms-surface="dark" data-cms-reveal="rise">');
    const style = pageStyle(home);
    expect(style).toContain('[data-cms-reveal="fade"]');
    expect(style).toContain('[data-cms-reveal="rise"]');
  });

  it("standard without any reveal emits the page transition and no reveal rule or wrapper", () => {
    const home = render(withReveal("standard", {})).get("/index.html")!;
    expect(home).not.toContain("data-cms-reveal");
    expect(pageStyle(home)).toContain("@view-transition{navigation:auto}");
  });

  for (const motion of ["none", undefined] as const) {
    it(`motion ${motion ?? "absent"} emits nothing, whatever a section asks for`, () => {
      const withField = render(withReveal(motion, { hero: "fade", "featured-offer": "rise" }));
      const without = render(withReveal(motion, {}));
      const home = withField.get("/index.html")!;
      expect(home).not.toContain('data-cms-reveal="');
      expect(home).not.toContain("view-transition");
      expect(home).not.toContain("cms-reveal-");
      expect(pageStyle(home)).toBe(pageStyle(without.get("/index.html")!));
      // Only the section's own config differs in the payload; every other page is identical.
      for (const [path, html] of without)
        if (path.endsWith(".html") && path !== "/index.html") expect(withField.get(path)).toBe(html);
    });
  }
});
