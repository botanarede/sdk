/**
 * SiteFooter — layout component for footer slot.
 *
 * Renders brand info, quick links, social links, and copyright.
 * Accessible semantic HTML with keyboard-navigable links.
 */
import { createElement } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { safeHref } from "../../core/safe-href.js";
import {
  isLoading,
  isError,
  getErrorMessage,
  css,
  sectionStyle,
  loadingStyle,
  errorStyle,
  linkStyle,
} from "./helpers.js";
import { icon } from "./icons.js";

interface QuickLink {
  label: string;
  href: string;
}

interface SocialLink {
  platform: string;
  url: string;
  /** A drawn icon instead of the platform name as text; the name stays the link's accessible name. */
  icon?: "instagram" | "whatsapp" | "facebook" | "youtube";
}

interface OpeningHours {
  day: string;
  value: string;
}

interface FooterLocation {
  heading?: string;
  address?: string;
  mapImage?: string;
  mapAlt?: string;
  mapLink?: string;
  mapLinkLabel?: string;
}

export function SiteFooter(props: CmsComponentProps) {
  const { sectionId } = props;

  if (isLoading(props)) {
    return createElement(
      "footer",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      "Loading footer…",
    );
  }

  if (isError(props)) {
    return createElement(
      "footer",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  const brandName = props.brandName as string | undefined;
  const tagline = props.tagline as string | undefined;
  const quickLinks = (props.quickLinks as QuickLink[] | undefined) ?? [];
  const social = (props.social as SocialLink[] | undefined) ?? [];
  const copyrightYear = (props.copyrightYear as number | undefined) ?? 2026;
  const logo = props.logo as { url: string; alt?: string } | undefined;
  const location = props.location as FooterLocation | undefined;
  // An unsafe map link is dropped: the map image stays, without a link.
  const mapLink = safeHref(location?.mapLink);
  const restrictedLink = props.restrictedLink as QuickLink | undefined;
  const linksHeading = (props.linksHeading as string | undefined) ?? "Links";
  const socialHeading = (props.socialHeading as string | undefined) ?? "Social";
  const rightsText = (props.rightsText as string | undefined) ?? "All rights reserved.";
  const hours = (props.hours as OpeningHours[] | undefined) ?? [];
  const hoursHeading = (props.hoursHeading as string | undefined) ?? "Opening hours";
  const about = (props.about as string[] | undefined) ?? [];

  // Empty state: no brand, no links, no social
  if (
    !brandName &&
    !tagline &&
    quickLinks.length === 0 &&
    social.length === 0 &&
    !location &&
    hours.length === 0 &&
    about.length === 0
  ) {
    return createElement(
      "footer",
      {
        "data-section-id": sectionId,
        role: "contentinfo",
        style: { padding: "1rem", textAlign: "center" as const, color: css.textMuted },
      },
      "No footer content configured.",
    );
  }

  // A theme surface gives the footer its `bg` (the scoped rule sets the tokens); without one the colour is as before.
  const surface = props.surface as string | undefined;
  const footerStyle = {
    ...sectionStyle,
    backgroundColor: surface ? css.bg : css.surface,
    borderTop: `1px solid ${css.border}`,
  };

  const gridContainer = {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "2rem",
    maxWidth: "1200px",
    margin: "0 auto",
  };

  return createElement(
    "footer",
    {
      "data-section-id": sectionId,
      ...(surface ? { "data-cms-surface": surface } : {}),
      style: footerStyle,
      role: "contentinfo",
    },
    createElement(
      "div",
      { style: gridContainer },
      // Brand section
      createElement(
        "div",
        null,
        logo
          ? createElement("img", {
              src: logo.url,
              alt: logo.alt ?? brandName ?? "",
              width: 80,
              height: 112,
              loading: "lazy",
              decoding: "async",
              style: { height: "auto", maxWidth: "5rem", display: "block", marginBottom: "0.75rem" },
            })
          : null,
        brandName
          ? createElement("p", { style: { fontWeight: 700, fontSize: "1.125rem", marginBottom: "0.5rem" } }, brandName)
          : null,
        tagline ? createElement("p", { style: { color: css.textMuted, fontSize: "0.875rem" } }, tagline) : null,
      ),
      // Quick Links
      quickLinks.length > 0
        ? createElement(
            "nav",
            { "aria-label": linksHeading },
            createElement(
              "h3",
              { style: { fontWeight: 600, marginBottom: "0.75rem", fontSize: "0.875rem" } },
              linksHeading,
            ),
            createElement(
              "ul",
              { style: { listStyle: "none", padding: 0, margin: 0 } },
              ...quickLinks.map((link) =>
                createElement(
                  "li",
                  { key: link.href, style: { marginBottom: "0.5rem" } },
                  createElement(
                    "a",
                    { href: safeHref(link.href), style: { ...linkStyle, fontSize: "0.875rem" } },
                    link.label,
                  ),
                ),
              ),
            ),
          )
        : null,
      // Social Links
      social.length > 0
        ? createElement(
            "nav",
            { "aria-label": socialHeading },
            createElement(
              "h3",
              { style: { fontWeight: 600, marginBottom: "0.75rem", fontSize: "0.875rem" } },
              socialHeading,
            ),
            createElement(
              "ul",
              { style: { listStyle: "none", padding: 0, margin: 0 } },
              ...social.map((item) =>
                createElement(
                  "li",
                  { key: item.platform, style: { marginBottom: "0.5rem" } },
                  createElement(
                    "a",
                    {
                      href: safeHref(item.url),
                      style: { ...linkStyle, fontSize: "0.875rem" },
                      target: "_blank",
                      rel: "noopener noreferrer",
                      ...(item.icon ? { "aria-label": item.platform } : {}),
                    },
                    item.icon ? icon(item.icon) : item.platform,
                  ),
                ),
              ),
            ),
          )
        : null,
      // Location: address, static map image and a map link
      location
        ? createElement(
            "div",
            { "data-footer-location": true },
            location.heading
              ? createElement(
                  "h3",
                  { style: { fontWeight: 600, marginBottom: "0.75rem", fontSize: "0.875rem" } },
                  location.heading,
                )
              : null,
            location.mapImage
              ? createElement(
                  mapLink ? "a" : "div",
                  mapLink ? { href: mapLink, target: "_blank", rel: "noopener noreferrer" } : null,
                  createElement("img", {
                    src: location.mapImage,
                    alt: location.mapAlt ?? "",
                    width: 471,
                    height: 196,
                    loading: "lazy",
                    decoding: "async",
                    style: { width: "100%", height: "auto", borderRadius: "0.375rem" },
                  }),
                )
              : null,
            mapLink && location.mapLinkLabel
              ? createElement(
                  "a",
                  {
                    href: mapLink,
                    target: "_blank",
                    rel: "noopener noreferrer",
                    style: { ...linkStyle, fontSize: "0.875rem", display: "inline-block", marginTop: "0.5rem" },
                  },
                  location.mapLinkLabel,
                )
              : null,
            location.address
              ? createElement(
                  "p",
                  { style: { color: css.textMuted, fontSize: "0.875rem", marginTop: "0.5rem" } },
                  location.address,
                )
              : null,
          )
        : null,
      // Opening hours: a two-column list of day and value
      hours.length > 0
        ? createElement(
            "div",
            { "data-footer-hours": true },
            createElement(
              "h3",
              { style: { fontWeight: 600, marginBottom: "0.75rem", fontSize: "0.875rem" } },
              hoursHeading,
            ),
            createElement(
              "dl",
              { style: { display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.5rem 1rem", margin: 0 } },
              ...hours.flatMap((entry, index) => [
                createElement("dt", { key: `day-${index}`, style: { fontSize: "0.875rem" } }, entry.day),
                createElement(
                  "dd",
                  { key: `value-${index}`, style: { fontSize: "0.875rem", color: css.textMuted, margin: 0 } },
                  entry.value,
                ),
              ]),
            ),
          )
        : null,
    ),
    // About text, below the columns
    about.length > 0
      ? createElement(
          "div",
          { "data-footer-about": true, style: { maxWidth: "1200px", margin: "2rem auto 0" } },
          ...about.map((paragraph, index) =>
            createElement(
              "p",
              { key: index, style: { color: css.textMuted, fontSize: "0.875rem", marginBottom: "0.75rem" } },
              paragraph,
            ),
          ),
        )
      : null,
    // Copyright
    createElement(
      "p",
      {
        style: {
          textAlign: "center",
          marginTop: "2rem",
          paddingTop: "1rem",
          borderTop: `1px solid ${css.border}`,
          color: css.textMuted,
          fontSize: "0.75rem",
        },
      },
      `© ${copyrightYear}${brandName ? ` ${brandName}` : ""}. ${rightsText}`,
      restrictedLink
        ? createElement(
            "a",
            {
              href: safeHref(restrictedLink.href),
              rel: "nofollow",
              style: { ...linkStyle, marginLeft: "0.75rem", fontSize: "0.75rem" },
            },
            restrictedLink.label,
          )
        : null,
    ),
  );
}
