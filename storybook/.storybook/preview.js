/** Theme switch: every story renders under the stylesheet `themeCss` produces for the selected synthetic theme. */
import { createElement, Fragment } from "react";
import { SiteSettingsSchema } from "@botanarede/sdk";
import { themeCss } from "@botanarede/sdk/render";
import { THEMES } from "../src/themes.js";

const STYLES = Object.fromEntries(
  Object.entries(THEMES).map(([name, theme]) => [
    name,
    themeCss(SiteSettingsSchema.parse({ title: "Workshop", baseUrl: "https://workshop.example.test", ...theme })),
  ]),
);

function withTheme(Story, context) {
  return createElement(
    Fragment,
    null,
    createElement("style", { dangerouslySetInnerHTML: { __html: STYLES[context.globals.theme] } }),
    createElement(Story),
  );
}

export default {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: "Synthetic site theme",
      toolbar: { title: "Theme", icon: "paintbrush", items: Object.keys(THEMES), dynamicTitle: true },
    },
  },
  initialGlobals: { theme: "paper" },
  parameters: { layout: "fullscreen" },
};
