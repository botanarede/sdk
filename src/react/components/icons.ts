/**
 * Small inline SVG icons drawn in this repository (24x24, stroke only, `currentColor`), so a component needs no icon
 * package and takes its colour from the surrounding token. Internal to `/react/components`: not exported from the entry.
 */
import { createElement } from "react";
import type { ReactElement } from "react";

export type IconName =
  | "instagram"
  | "whatsapp"
  | "facebook"
  | "youtube"
  | "phone"
  | "mail"
  | "menu"
  | "calendar"
  | "clock"
  | "map-pin"
  | "utensils"
  | "wine";

type Shape = readonly [tag: "path" | "rect" | "circle", attributes: Readonly<Record<string, string | number>>];

const ICONS: Readonly<Record<IconName, readonly Shape[]>> = {
  instagram: [
    ["rect", { x: 3, y: 3, width: 18, height: 18, rx: 5 }],
    ["circle", { cx: 12, cy: 12, r: 4 }],
    ["circle", { cx: 17.5, cy: 6.5, r: 0.5 }],
  ],
  whatsapp: [
    ["path", { d: "M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.6L3 21z" }],
    ["path", { d: "M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-2L9 8.5z" }],
  ],
  facebook: [["path", { d: "M15 3h-2a4 4 0 0 0-4 4v3H6v4h3v7h4v-7h3l1-4h-4V7a1 1 0 0 1 1-1h2z" }]],
  youtube: [
    ["rect", { x: 2, y: 5, width: 20, height: 14, rx: 4 }],
    ["path", { d: "M10 9l5 3-5 3z" }],
  ],
  phone: [
    ["path", { d: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" }],
  ],
  mail: [
    ["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }],
    ["path", { d: "M3 7l9 6 9-6" }],
  ],
  // The five below follow Lucide (ISC licence), see NOTICE.
  menu: [
    ["path", { d: "M4 6h16" }],
    ["path", { d: "M4 12h16" }],
    ["path", { d: "M4 18h16" }],
  ],
  calendar: [
    ["path", { d: "M8 2v4" }],
    ["path", { d: "M16 2v4" }],
    ["rect", { x: 3, y: 4, width: 18, height: 18, rx: 2 }],
    ["path", { d: "M3 10h18" }],
  ],
  clock: [
    ["circle", { cx: 12, cy: 12, r: 10 }],
    ["path", { d: "M12 6v6l4 2" }],
  ],
  "map-pin": [
    [
      "path",
      { d: "M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" },
    ],
    ["circle", { cx: 12, cy: 10, r: 3 }],
  ],
  utensils: [
    ["path", { d: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" }],
    ["path", { d: "M7 2v20" }],
    ["path", { d: "M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" }],
  ],
  wine: [
    ["path", { d: "M8 22h8" }],
    ["path", { d: "M7 10h10" }],
    ["path", { d: "M12 15v7" }],
    ["path", { d: "M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z" }],
  ],
};

/** An icon as an `svg` element hidden from assistive technology; the link or button around it carries the name. */
export function icon(name: IconName, size = 24): ReactElement {
  return createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": true,
      focusable: false,
    },
    ...ICONS[name].map(([tag, attributes], index) => createElement(tag, { key: index, ...attributes })),
  );
}
