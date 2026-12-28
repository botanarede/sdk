/**
 * Site chrome of a rendered release (the reference site's chrome): a header with the logo, the navigation and, on narrow screens, a menu button that opens
 * the same links (plus mobile-only shortcuts) in a side sheet; and the SDK footer. Same markup as the reference site, so the
 * parity mode compares equal; the sheet's state needs the browser runtime (hydration).
 */
import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { SiteFooter } from "../components/site-footer.js";
import { icon } from "../components/icons.js";
import { safeHref } from "../../core/safe-href.js";
import { uiText } from "../../text/index.js";
import { openModal, closeModal } from "../../interactions/modal.js";
import type { SurfaceName } from "../../schema/tenant-config.js";
import type { HeaderLayout, LanguageLink, NavLink } from "../../render/site-payload.js";

export interface SiteHeaderProps {
  readonly title: string;
  readonly logo?: { readonly url: string; readonly alt: string };
  readonly nav: readonly NavLink[];
  readonly menuLinks: readonly NavLink[];
  readonly menuLabel: string;
  readonly closeLabel: string;
  /** A theme surface: the header and its sheet carry `data-cms-surface`. Absent: the markup is unchanged. */
  readonly surface?: SurfaceName;
  /** Logo size and menu position: the header carries `data-logo`, `data-nav`, `data-nav-align` for the keys set. */
  readonly layout?: HeaderLayout;
  /** The language switcher's links. Absent: no switcher, and the markup is unchanged. */
  readonly languages?: readonly LanguageLink[];
  /** Where the logo links: the home of the page's locale. Default `/`. */
  readonly homeHref?: string;
  /** The route of the page being shown: the link with this `href` gets `aria-current="page"`. Absent: no link does. */
  readonly currentHref?: string;
}

/** `aria-current="page"` for the link whose `href` is the current route; nothing for any other link. */
const currentOf = (item: NavLink, currentHref: string | undefined) =>
  currentHref !== undefined && item.href === currentHref ? { "aria-current": "page" as const } : {};

/** One plain link per locale to the same page; the current one is marked. */
function languageNav(languages: readonly LanguageLink[]) {
  return createElement(
    "nav",
    { "aria-label": uiText("ui.nav.language"), className: "site-languages" },
    languages.map((language) =>
      createElement(
        "a",
        {
          key: language.code,
          href: safeHref(language.href),
          hrefLang: language.code,
          ...(language.current ? { "aria-current": "true" as const } : {}),
        },
        language.label || language.code,
      ),
    ),
  );
}

export function SiteHeader({
  title,
  logo,
  nav,
  menuLinks,
  menuLabel,
  closeLabel,
  surface,
  layout,
  currentHref,
  languages,
  homeHref = "/",
}: SiteHeaderProps) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    if (dialogRef.current) closeModal(dialogRef.current);
    setOpen(false);
  }, []);

  // The sheet is a native modal <dialog> that exists only while open, so a page without an open sheet keeps its
  // server HTML byte for byte. Esc, the backdrop click, the focus trap and the focus return come from the browser
  // and the modal helper.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return undefined;
    openModal(dialog, { returnFocus: buttonRef.current, lockScroll: true, onClose: () => setOpen(false) });
    return () => closeModal(dialog);
  }, [open]);

  return createElement(
    "header",
    {
      className: "site-header",
      "data-cms-part": "header",
      ...(surface ? { "data-cms-surface": surface } : {}),
      ...(layout?.logoSize ? { "data-logo": layout.logoSize } : {}),
      ...(layout?.nav ? { "data-nav": layout.nav } : {}),
      ...(layout?.navAlign ? { "data-nav-align": layout.navAlign } : {}),
    },
    createElement(
      "a",
      { href: homeHref, className: "site-brand", "aria-label": title },
      logo
        ? createElement("img", { src: logo.url, alt: logo.alt, width: 150, height: 150, decoding: "async" })
        : createElement("span", null, title),
    ),
    createElement(
      "nav",
      { "aria-label": uiText("ui.nav.main"), className: "site-nav" },
      nav.map((item) =>
        createElement("a", { key: item.href, href: safeHref(item.href), ...currentOf(item, currentHref) }, item.label),
      ),
    ),
    languages ? languageNav(languages) : null,
    createElement(
      "button",
      {
        ref: buttonRef,
        type: "button",
        className: "site-menu-button",
        "aria-haspopup": "dialog",
        "aria-expanded": open,
        ...(layout?.menuButton === "icon" ? { "aria-label": menuLabel } : {}),
        onClick: () => setOpen(true),
      },
      layout?.menuButton === "icon" ? icon("menu", 24) : menuLabel,
    ),
    open
      ? createElement(
          "dialog",
          {
            ref: dialogRef,
            className: "site-sheet",
            ...(surface ? { "data-cms-surface": surface } : {}),
            "aria-label": menuLabel,
            // Layout of the open sheet; the closed element does not exist, so nothing can override the UA hiding rule.
            style: { position: "fixed", inset: "0 0 0 auto", margin: 0, maxHeight: "100%", border: "none" },
          },
          // The backdrop cannot be styled inline; the shared sheet CSS stays byte-identical, so the open sheet carries its own rule.
          createElement("style", null, "dialog.site-sheet::backdrop{background:rgba(0,0,0,0.5)}"),
          createElement(
            "button",
            { type: "button", className: "site-sheet-close", "aria-label": closeLabel, onClick: close },
            "×",
          ),
          createElement(
            "nav",
            { "aria-label": menuLabel },
            [...nav, ...menuLinks].map((item) =>
              createElement(
                "a",
                {
                  key: `${item.href}-${item.label}`,
                  href: safeHref(item.href),
                  ...currentOf(item, currentHref),
                  onClick: close,
                },
                item.label,
              ),
            ),
          ),
          languages ? languageNav(languages) : null,
        )
      : null,
  );
}

const noDispatch = async () => ({ ok: true }) as never;

/** The SDK footer with the tenant's footer settings. */
export function SiteFooterBlock({
  settings,
  surface,
  layout,
}: {
  readonly settings: Record<string, unknown>;
  readonly surface?: SurfaceName;
  readonly layout?: "columns" | "three";
}) {
  // `surface` and `layout` come only from `site.theme.footer`, which the engine validated: a key in the footer
  // settings never sets them.
  return createElement(SiteFooter, {
    sectionId: "site-footer",
    dispatch: noDispatch,
    ...settings,
    surface,
    // Present even when undefined so a `layout` key in the settings can never pick the theme's layout.
    layout,
  } as never);
}

/** Header and sheet styles; narrow screens swap the inline nav for the menu button. */
export const SITE_CHROME_CSS = [
  ".site-header{display:flex;gap:1.5rem;align-items:center;justify-content:space-between;padding:0.75rem 1.5rem;border-bottom:1px solid var(--cms-color-border);background:var(--cms-color-surface);position:sticky;top:0;z-index:40}",
  ".site-brand{display:flex;align-items:center;color:inherit;text-decoration:none;font-weight:700}",
  ".site-brand img{height:3rem;width:auto}",
  ".site-nav{display:flex;gap:1.25rem;flex-wrap:wrap}",
  ".site-nav a,.site-sheet a{color:inherit;text-decoration:none;font-weight:500}",
  ".site-nav a:hover,.site-sheet a:hover{color:var(--cms-color-accent)}",
  ".site-menu-button{display:none;padding:0.5rem 0.9rem;border:1px solid var(--cms-color-border);border-radius:0.375rem;background:transparent;color:inherit;cursor:pointer}",
  ".site-sheet-backdrop{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,0.5);display:flex;justify-content:flex-end}",
  ".site-sheet{width:min(20rem,85vw);height:100%;background:var(--cms-color-surface);color:var(--cms-color-text);padding:1.25rem;outline:none;display:flex;flex-direction:column;gap:1rem}",
  ".site-sheet nav{display:flex;flex-direction:column;gap:1rem;font-size:1.125rem}",
  ".site-sheet-close{align-self:flex-end;background:none;border:none;font-size:1.75rem;line-height:1;cursor:pointer;color:inherit}",
  "@media (max-width:768px){.site-nav{display:none}.site-menu-button{display:inline-flex}}",
].join("");

/**
 * Added only on a page whose route is a menu link's `href`. The marker is bold, so it never depends on colour alone;
 * `colors.navActive` (variable `--cms-color-nav-active`, also settable per surface) colours it, and without that
 * variable the link keeps its own colour.
 */
export const SITE_CHROME_CURRENT_CSS =
  '.site-nav a[aria-current="page"],.site-sheet a[aria-current="page"]{font-weight:700;color:var(--cms-color-nav-active,inherit)}';

/** Added only with a language switcher: a row in the header, and in the sheet on narrow screens. */
export const SITE_CHROME_LANGUAGES_CSS = [
  ".site-languages{display:flex;gap:0.75rem;flex-wrap:wrap}",
  ".site-languages a{color:inherit;text-decoration:none}",
  ".site-languages a:hover{color:var(--cms-color-accent)}",
  ".site-languages a[aria-current]{font-weight:700;text-decoration:underline}",
  '.site-header[data-nav="center"]>.site-languages{justify-self:end}',
  "@media (max-width:768px){.site-header>.site-languages{display:none}}",
].join("");

/** Added only when the theme gives the header a surface: its background and the sheet's come from the surface's `bg`. */
export const SITE_CHROME_SURFACE_CSS =
  ".site-header[data-cms-surface],.site-sheet[data-cms-surface]{background:var(--cms-color-bg);color:var(--cms-color-text)}";

/**
 * Added only when the theme sets a header layout key. The guard keeps the menu inside the viewport (links wrap to
 * another line, never run off); the attribute rules are closed values the SDK owns. Wide screens only: below 769 px the
 * menu button replaces the inline menu as before, and `lg` is capped at the `md` height so a phone's sticky header
 * stays compact. Centred menu: three columns, so it is centred in the header when it
 * fits between the logo and the free side; when it does not, the middle column narrows and the links wrap.
 * shortcut: the menu is exactly centred only while the logo is not wider than its share of the row; upgrade with a
 * measured logo width if a tenant needs a centred menu beside a very wide logo.
 */
export const SITE_CHROME_LAYOUT_CSS = [
  ".site-brand{flex-shrink:0}",
  ".site-nav{min-width:0}",
  ".site-nav a{white-space:nowrap}",
  '.site-header[data-logo="sm"] .site-brand img{height:3rem}',
  '.site-header[data-logo="md"] .site-brand img{height:5rem}',
  '.site-header[data-logo="lg"] .site-brand img{height:8rem}',
  '@media (max-width:768px){.site-header[data-logo="lg"] .site-brand img{height:5rem}}',
  '.site-header[data-nav-align="bottom"] .site-nav{align-self:flex-end}',
  "@media (min-width:769px){",
  '.site-header[data-nav="center"]{display:grid;grid-template-columns:minmax(max-content,1fr) auto minmax(max-content,1fr)}',
  '.site-header[data-nav="center"] .site-nav{justify-content:center}',
  "}",
].join("");
