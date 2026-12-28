/**
 * MembersGrid — section component with member cards.
 *
 * Renders a responsive grid of member cards with photos and links.
 */
import { createElement } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { imageAttributes } from "../../core/image.js";
import {
  isLoading,
  isError,
  getErrorMessage,
  css,
  sectionStyle,
  headingStyle,
  loadingStyle,
  errorStyle,
  emptyStyle,
  gridStyle,
  cardStyle,
  linkStyle,
} from "./helpers.js";

interface MemberItem {
  name: string;
  instrument: string;
  photo: string;
  instagram?: string;
}

export function MembersGrid(props: CmsComponentProps) {
  const { sectionId } = props;

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.members.loading"),
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  const heading = props.heading as string | undefined;
  const members = (props.members as MemberItem[] | undefined) ?? [];

  if (members.length === 0) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.members.empty"));
  }

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? uiText("ui.members.label") },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    createElement(
      "div",
      { style: gridStyle("200px") },
      ...members.map((member) =>
        createElement(
          "div",
          { key: member.name, style: { ...cardStyle, textAlign: "center" as const } },
          createElement("img", {
            ...imageAttributes(member.photo, {
              width: 640,
              height: 384,
              sizes: "(max-width: 768px) 100vw, 25vw",
              loader: props.imageLoader,
            }),
            alt: member.name,
            style: {
              width: "100%",
              height: "12rem",
              objectFit: "cover" as const,
            },
          }),
          createElement(
            "div",
            { style: { padding: "1rem" } },
            createElement("h3", { style: { fontWeight: 600, fontSize: "1rem", marginBottom: "0.25rem" } }, member.name),
            createElement(
              "p",
              { style: { fontSize: "0.875rem", color: css.textMuted, marginBottom: "0.5rem" } },
              member.instrument,
            ),
            member.instagram
              ? createElement(
                  "a",
                  {
                    href: `https://instagram.com/${member.instagram.replace("@", "")}`,
                    style: { ...linkStyle, fontSize: "0.75rem" },
                    target: "_blank",
                    rel: "noopener noreferrer",
                    "aria-label": uiText("ui.members.instagram", undefined, { name: String(member.name) }),
                  },
                  `@${member.instagram.replace("@", "")}`,
                )
              : null,
          ),
        ),
      ),
    ),
  );
}
