/**
 * The theme's CSS bytes, as one pure function. The engine writes them to `/_cms/theme.css` and every page links
 * that file. A page with a `pageBackgrounds` entry carries its page id in the page's `data-cms-page` attribute, so
 * its override lives here with the rest of the theme. No framework, I/O, environment or clock.
 */
import { GENERIC_FONT_FAMILIES, SURFACE_COLOR_KEYS, type SiteSettings, type Theme } from "../schema/site-document.js";
import type { SurfaceName } from "../schema/tenant-config.js";
import { motionCss, pageTransitionCss, revealCss, type MotionPreset, type RevealValue } from "../motion/index.js";
import { colorTokens, lightColors } from "../theme/tokens.js";
import { prefixUrl } from "./base-path.js";

const cssName = (token: string): string => token.replace(/^var\((.*)\)$/, "$1");
const stripCss = (value: string): string => value.replace(/[;{}<>]/g, "");
/** The hero title sizes the theme names (`md` is the component's own default). */
const HERO_TITLE_SIZES = { md: "2.5rem", lg: "3.25rem", xl: "4rem" } as const;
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
  const heroRules =
    heroBox +
    (heroTitle.length > 0 ? `${HERO_SELECTOR} h1{${heroTitle.join(";")}}` : "") +
    (hero?.arrows === "light"
      ? `${HERO_SELECTOR}>button{background:var(--cms-hero-arrow-bg)!important;color:var(--cms-hero-arrow-color)!important}`
      : "");
  // The column is `<main>` after the site header, so it exists only in the full kind (the logo-only kind has no header),
  // and it keeps 1rem from each screen edge. The header and footer are not in it, and the page background stays on `body`.
  const contentColumn =
    contentWidth !== undefined
      ? ".site-header~main{width:min(var(--cms-content-width),100% - 2rem);margin-inline:auto}"
      : "";
  const surfaceRules = surfaces.map((name) => {
    const set = theme?.surfaces?.[name] ?? {};
    const variables = SURFACE_COLOR_KEYS.filter((key) => set[key] !== undefined).map(
      (key) => `${cssName(colorTokens[key])}:${stripCss(set[key]!)}`,
    );
    return `[data-cms-surface="${name}"]{${[...variables, "background-color:var(--cms-color-bg)", "color:var(--cms-color-text)"].join(";")}}`;
  });
  // Sorted by id so the file is canonical even when the stored record's key order is not.
  const pageBackgrounds = Object.entries(theme?.pageBackgrounds ?? {})
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([pageId, background]) => pageBackgroundRule(site, pageId, background, basePath))
    .join("");
  return `${faces.join("")}:root{${declarations.join(";")}}${bodyCss(site, theme?.background, basePath)}${pageBackgrounds}${headings}${heroRules}${contentColumn}${surfaceRules.join("")}${motionCss(theme?.motion)}${motionExtrasCss(theme?.motion, reveals)}`;
}
