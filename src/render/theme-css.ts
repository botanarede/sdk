/**
 * The theme's CSS bytes, as one pure function. The engine writes them to `/_cms/theme.css` and every page links
 * that file. A page with a `pageBackgrounds` entry carries its page id in the page's `data-cms-page` attribute, so
 * its override lives here with the rest of the theme. No framework, I/O, environment or clock.
 */
import {
  GENERIC_FONT_FAMILIES,
  SURFACE_COLOR_KEYS,
  type HeadingSize,
  type SiteSettings,
  type Theme,
} from "../schema/site-document.js";
import type { SurfaceName } from "../schema/tenant-config.js";
import { motionCss, pageTransitionCss, revealCss, type MotionPreset, type RevealValue } from "../motion/index.js";
import { HEADING_STYLE_SELECTOR, LINK_STYLE_SELECTOR } from "../schema/theme-style-selectors.js";
import { colorTokens, lightColors } from "../theme/tokens.js";
import { prefixUrl } from "./base-path.js";

const cssName = (token: string): string => token.replace(/^var\((.*)\)$/, "$1");
const stripCss = (value: string): string => value.replace(/[;{}<>]/g, "");
/** The hero title sizes the theme names (`md` is the component's own default); `lg2` sits between `lg` and `xl`. */
const HERO_TITLE_SIZES = { md: "2.5rem", lg: "3.25rem", lg2: "3.5rem", xl: "4rem" } as const;
/** Fixed section heading sizes; `xl` and `2xl` have their own responsive rules. */
const HEADING_SIZES = { md: "1.5rem", lg: "2.5rem", "2xl": "4rem" } as const;
/** The SDK's mobile breakpoint: the same 768px the chrome uses; `xl` keeps its 48px floor through it. */
const MOBILE_BREAKPOINT = "@media (max-width:768px)";
/** The fixed panel heading step stays 64px through 701px and uses 48px at or below 700px. */
const PANEL_MOBILE_BREAKPOINT = "@media (max-width:700px)";
/** Section block padding; `lg` is 2.5rem below the mobile breakpoint. */
const SECTION_SPACING = { md: "2rem", lg: "4rem" } as const;
/** Gaps between consecutive top-level blocks of `<main>`. */
const SECTION_GAP = { none: "0", sm: "1.75rem", lg: "4rem" } as const;
const GAP_ORDER = { none: 0, sm: 1, lg: 2 } as const;

/** The font-size rule for one heading selector; only the responsive steps emit a media rule. */
function headingSizeRule(selector: string, size: HeadingSize): string {
  if (size === "xl") {
    return `${selector}{font-size:clamp(2.5rem, 4vw, 4rem)!important;line-height:1;letter-spacing:0.01em}${MOBILE_BREAKPOINT}{${selector}{font-size:3rem!important}}`;
  }
  if (size === "2xl") {
    return `${selector}{font-size:${HEADING_SIZES[size]}!important}${PANEL_MOBILE_BREAKPOINT}{${selector}{font-size:3rem!important}}`;
  }
  return `${selector}{font-size:${HEADING_SIZES[size]}!important}`;
}
/** Link colours by token name, so a link follows the surface it sits on. */
const LINK_COLORS = {
  accent: "var(--cms-color-accent)",
  accent2: "var(--cms-color-accent-2)",
  text: "var(--cms-color-text)",
} as const;
/** Section roots: the site header and footer are outside `<main>`. */
const SECTION_SELECTOR = "main [data-section-id]";
/** The default section heading, selected by its serialized inline style. */
const SECTION_HEADING_SELECTOR = `${SECTION_SELECTOR} h2${HEADING_STYLE_SELECTOR}`;
/** The contained hero's corner radii (`sm` is the default). */
const HERO_RADII = { none: "0", sm: "0.5rem", md: "1rem" } as const;
/** The contained hero's width in px when the theme sets none. */
const HERO_DEFAULT_WIDTH = 1200;
/** Light arrows: a light-grey circle and a dark chevron (contrast above 3:1); `dark` is the component default. */
const HERO_LIGHT_ARROWS = ["--cms-hero-arrow-bg:#e5e7eb", "--cms-hero-arrow-color:#111827"];
/** The hero carousel's root; its previous and next buttons are its direct `button` children (the dots sit in a list). */
const HERO_SELECTOR = '[aria-roledescription="carousel"]';
const GENERIC_FAMILIES: ReadonlySet<string> = new Set(GENERIC_FONT_FAMILIES);

/** The one shared theme stylesheet of a release. */
export const THEME_CSS_PATH = "/_cms/theme.css";

type Background = NonNullable<Theme["background"]>;

/** A font stack as a CSS value: quoted family names, a generic family last (`sans-serif` is appended when missing). */
function fontStack(stack: readonly string[]): string {
  const names = stack.map((name) => (GENERIC_FAMILIES.has(name) ? name : `"${name}"`));
  return (GENERIC_FAMILIES.has(stack[stack.length - 1]!) ? names : [...names, "sans-serif"]).join(", ");
}

/** The page transition and the reveal rules, only with the `standard` preset: the theme switch wins over a section's `reveal`. */
function motionExtrasCss(preset: MotionPreset | undefined, reveals: readonly RevealValue[]): string {
  return preset === "standard" ? `${pageTransitionCss()}${revealCss(reveals)}` : "";
}

/** The body's background declarations; `colors.bg` stays the fallback colour of an image. */
function backgroundCss(background: Background, basePath: string): string {
  return (
    `background-color:var(--cms-color-bg);color:var(--cms-color-text);background-image:url("${prefixUrl(basePath, background.image)}")` +
    (background.size ? `;background-size:${background.size}` : "") +
    (background.repeat ? `;background-repeat:${background.repeat}` : "") +
    (background.attachment ? `;background-attachment:${background.attachment}` : "") +
    (background.position ? `;background-position:${background.position}` : "")
  );
}

/**
 * A page id as a CSS string: letters, digits, `_` and `-` stay readable, every other code point is a hex escape.
 * A page id is document data, so it must not be able to end the attribute selector and open a rule.
 */
function cssString(value: string): string {
  let escaped = "";
  for (const character of value) {
    const code = character.codePointAt(0)!;
    escaped += /^[A-Za-z0-9_-]$/.test(character) ? character : `\\${code.toString(16)} `;
  }
  return escaped;
}

/** The selector of the page's own background rule; the page id is an attribute on the page's `<body>`. */
function pageSelector(pageId: string): string {
  return `body[data-cms-page="${cssString(pageId)}"]`;
}

/**
 * The body declarations with the theme's font stack and the given background (the plain shorthand when there is
 * none). `reset` first clears every background longhand: the shared file already sets the site background on
 * `body`, so a page override must reset the properties it does not set itself (attachment, position) or the site's
 * would leak in.
 */
function bodyDeclarations(
  site: SiteSettings,
  background: Background | undefined,
  basePath: string,
  reset = false,
): string {
  const bodyFont = site.theme?.fonts?.body ? "var(--cms-font-body, system-ui,sans-serif)" : "system-ui,sans-serif";
  // shortcut: the plain `background` shorthand stays when no image is set (byte-identical output); drop it once a release may change bytes.
  const backgroundRule = background
    ? backgroundCss(background, basePath)
    : "background:var(--cms-color-bg);color:var(--cms-color-text)";
  return `margin:0;font-family:${bodyFont};${reset ? "background:var(--cms-color-bg);" : ""}${backgroundRule}`;
}

function bodyCss(site: SiteSettings, background: Background | undefined, basePath: string): string {
  return `body{${bodyDeclarations(site, background, basePath)}}`;
}

/** One page's background rule, keyed by the page id attribute every rendered page carries. */
function pageBackgroundRule(site: SiteSettings, pageId: string, background: Background, basePath: string): string {
  return `${pageSelector(pageId)}{${bodyDeclarations(site, background, basePath, true)}}`;
}

/**
 * Version of the theme CSS contract: the selectors and custom properties that rendered pages rely on.
 * Bump this integer whenever a selector or custom property in the theme CSS changes.
 */
export const themeCssContract = 1;

/**
 * The complete shared theme stylesheet: colour tokens as CSS variables, then, only for the theme fields the site
 * sets, `@font-face` rules, font, second-accent and background tokens, one scoped rule per used surface, one
 * page-id-keyed rule per `pageBackgrounds` entry, and the motion rules. A page without an entry keeps the site
 * background; the not-found page has no page id and keeps it too.
 *
 * The fourth argument is the base path used to prefix URLs in the stylesheet.
 */
export function themeCss(
  site: SiteSettings,
  surfaces: readonly SurfaceName[] = [],
  reveals: readonly RevealValue[] = [],
  basePath = "/",
): string {
  const { colors, theme } = site;
  const declarations = (Object.keys(lightColors) as (keyof typeof lightColors)[]).map((key) => {
    const value = colors[key] ?? lightColors[key];
    return `${cssName(colorTokens[key])}:${stripCss(value)}`;
  });
  if (colors.accent2 !== undefined) {
    declarations.push(
      `${cssName(colorTokens.accent2)}:${stripCss(colors.accent2)}`,
      `${cssName(colorTokens.accent2Hover)}:${stripCss(colors.accent2Hover ?? colors.accent2)}`,
      `${cssName(colorTokens.accent2Contrast)}:${stripCss(colors.accent2Contrast ?? colors.accentContrast ?? lightColors.accentContrast)}`,
    );
  }
  if (colors.navActive !== undefined)
    declarations.push(`${cssName(colorTokens.navActive)}:${stripCss(colors.navActive)}`);
  if (colors.heading !== undefined) declarations.push(`${cssName(colorTokens.heading)}:${stripCss(colors.heading)}`);
  if (colors.danger !== undefined) declarations.push(`${cssName(colorTokens.danger)}:${stripCss(colors.danger)}`);
  const hero = theme?.hero;
  if (hero?.titleColor !== undefined) declarations.push(`--cms-hero-title-color:${stripCss(hero.titleColor)}`);
  if (hero?.titleSize !== undefined) declarations.push(`--cms-hero-title-size:${HERO_TITLE_SIZES[hero.titleSize]}`);
  if (hero?.arrows === "light") declarations.push(...HERO_LIGHT_ARROWS);
  if (hero?.layout === "contained") {
    declarations.push(`--cms-hero-width:${hero.width ?? HERO_DEFAULT_WIDTH}px`);
    declarations.push(`--cms-hero-radius:${HERO_RADII[hero.radius ?? "sm"]}`);
  }
  const contentWidth = theme?.layout?.contentWidth;
  if (contentWidth !== undefined) declarations.push(`--cms-content-width:${contentWidth}px`);
  if (theme?.fonts?.heading) declarations.push(`--cms-font-heading:${fontStack(theme.fonts.heading)}`);
  if (theme?.fonts?.body) declarations.push(`--cms-font-body:${fontStack(theme.fonts.body)}`);

  const faces = (theme?.fontFaces ?? []).map(
    (face) =>
      `@font-face{font-family:"${face.family}";src:url("${prefixUrl(basePath, face.src)}") format("woff2");font-weight:${face.weight ?? "400"};font-style:${face.style ?? "normal"};font-display:swap}`,
  );
  const headings = theme?.fonts?.heading ? "h1,h2,h3,h4,h5,h6{font-family:var(--cms-font-heading)}" : "";
  // The carousel keeps its inline style unchanged (pages without these keys stay byte-identical), so the rules exist
  // only for the keys that are set, and `!important` is what lets a page rule win over an inline style.
  const heroTitle = [
    hero?.titleColor !== undefined ? "color:var(--cms-hero-title-color)!important" : "",
    hero?.titleSize !== undefined ? "font-size:var(--cms-hero-title-size)!important" : "",
  ].filter(Boolean);
  // The box is a page rule too (the carousel's inline style stays unchanged); its absolutely placed arrows, dots and
  // overlay sit inside it and its `overflow:hidden` clips the slides to the radius.
  const heroBox =
    hero?.layout === "contained"
      ? `${HERO_SELECTOR}{width:min(var(--cms-hero-width),100% - 2rem)!important;margin:2rem auto!important;border-radius:var(--cms-hero-radius)!important}`
      : "";
  const heroTitleMobile =
    hero?.titleSizeMobile !== undefined
      ? `${MOBILE_BREAKPOINT}{${HERO_SELECTOR} h1{font-size:${HERO_TITLE_SIZES[hero.titleSizeMobile]}!important}}`
      : "";
  const heroRules =
    heroBox +
    (heroTitle.length > 0 ? `${HERO_SELECTOR} h1{${heroTitle.join(";")}}` : "") +
    (hero?.arrows === "light"
      ? `${HERO_SELECTOR}>button{background:var(--cms-hero-arrow-bg)!important;color:var(--cms-hero-arrow-color)!important}`
      : "") +
    heroTitleMobile;
  // The column is `<main>` after the site header, so it exists only in the full kind (the logo-only kind has no header),
  // and it keeps 1rem from each screen edge. The header and footer are not in it, and the page background stays on `body`.
  const contentColumn =
    contentWidth !== undefined
      ? ".site-header~main{width:min(var(--cms-content-width),100% - 2rem);margin-inline:auto}"
      : "";
  // Heading size is a closed step; a surface may override it for its own section headings only. Heading colour
  // falls back to the current text colour when no heading colour is set for the page or surface.
  const headingSize = theme?.headings?.size;
  const headingSizeRules = headingSize === undefined ? "" : headingSizeRule(`${SECTION_SELECTOR} h2`, headingSize);
  const headingColorSet =
    colors.heading !== undefined || surfaces.some((name) => theme?.surfaces?.[name]?.heading !== undefined);
  const headingColorRule = headingColorSet
    ? `${SECTION_HEADING_SELECTOR}{color:var(--cms-color-heading, var(--cms-color-text))!important}`
    : "";
  // Section block padding leaves the inline 1rem inline padding in place; `lg` tightens below the mobile breakpoint.
  const sectionSpacing = theme?.layout?.sectionSpacing;
  const sectionSpacingRules =
    sectionSpacing === undefined
      ? ""
      : sectionSpacing === "lg"
        ? `${SECTION_SELECTOR}{padding-top:4rem!important;padding-bottom:4rem!important}${MOBILE_BREAKPOINT}{${SECTION_SELECTOR}{padding-top:2.5rem!important;padding-bottom:2.5rem!important}}`
        : `${SECTION_SELECTOR}{padding-top:${SECTION_SPACING.md}!important;padding-bottom:${SECTION_SPACING.md}!important}`;
  const sectionGap = theme?.layout?.sectionGap;
  const sectionGapRule = sectionGap !== undefined ? `main>*+*{margin-top:${SECTION_GAP[sectionGap]}!important}` : "";
  const heroGap = theme?.layout?.heroGap;
  // One rule after the carousel, not an extra margin per section: when both are set the larger gap wins.
  const heroGapSize =
    heroGap === undefined
      ? undefined
      : sectionGap === undefined
        ? heroGap
        : GAP_ORDER[heroGap] >= GAP_ORDER[sectionGap]
          ? heroGap
          : sectionGap;
  const heroGapRule =
    heroGapSize !== undefined
      ? `main>[aria-roledescription="carousel"]+*,main>*:has([aria-roledescription="carousel"])+*{margin-top:${SECTION_GAP[heroGapSize]}!important}`
      : "";
  // Text links: colour and underline only for anchors that use the shared inline link style (never button anchors).
  const links = theme?.links;
  const linkDeclarations = [
    links?.color !== undefined ? `color:${LINK_COLORS[links.color]}!important` : "",
    links?.underline !== undefined
      ? `text-decoration:${links.underline === "always" ? "underline" : "none"}!important`
      : "",
  ].filter(Boolean);
  const linkRules = linkDeclarations.length > 0 ? `${LINK_STYLE_SELECTOR}{${linkDeclarations.join(";")}}` : "";
  const linkHoverRule =
    links?.underline === "hover"
      ? `${LINK_STYLE_SELECTOR}:hover,${LINK_STYLE_SELECTOR}:focus{text-decoration:underline!important}`
      : "";
  const surfaceRules = surfaces.map((name) => {
    const set = theme?.surfaces?.[name] ?? {};
    const variables = SURFACE_COLOR_KEYS.filter((key) => set[key] !== undefined).map(
      (key) => `${cssName(colorTokens[key])}:${stripCss(set[key]!)}`,
    );
    const surfaceHeadingSize =
      set.headingSize !== undefined
        ? headingSizeRule(`main [data-cms-surface="${name}"] [data-section-id] h2`, set.headingSize)
        : "";
    return `[data-cms-surface="${name}"]{${[...variables, "background-color:var(--cms-color-bg)", "color:var(--cms-color-text)"].join(";")}}${surfaceHeadingSize}`;
  });
  // Sorted by id so the file is canonical even when the stored record's key order is not.
  const pageBackgrounds = Object.entries(theme?.pageBackgrounds ?? {})
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([pageId, background]) => pageBackgroundRule(site, pageId, background, basePath))
    .join("");
  return `${faces.join("")}:root{${declarations.join(";")}}${bodyCss(site, theme?.background, basePath)}${pageBackgrounds}${headings}${heroRules}${contentColumn}${headingSizeRules}${headingColorRule}${sectionSpacingRules}${sectionGapRule}${heroGapRule}${linkRules}${linkHoverRule}${surfaceRules.join("")}${motionCss(theme?.motion)}${motionExtrasCss(theme?.motion, reveals)}`;
}
