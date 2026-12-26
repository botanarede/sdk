import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLlmsTxt from "starlight-llms-txt";
import starlightTypeDoc, { typeDocSidebarGroup } from "starlight-typedoc";

import { catalogueEntries } from "./scripts/component-catalogue.mjs";
import { getExportEntryPoints } from "./scripts/reference-entrypoints.mjs";

const entryPoints = getExportEntryPoints();
const componentPages = catalogueEntries();

export default defineConfig({
  site: "https://botanarede.github.io/sdk",
  integrations: [
    starlight({
      title: "Botana Rede SDK",
      description: "TypeScript SDK for tenant-agnostic sites, components, and rendering.",
      plugins: [
        starlightTypeDoc({
          entryPoints,
          tsconfig: "./tsconfig.typedoc.json",
          output: "reference",
          typeDoc: {
            entryFileName: "index",
            name: "@botanarede/sdk",
          },
          sidebar: {
            label: "API Reference",
            collapsed: false,
          },
        }),
        starlightLlmsTxt({
          projectName: "Botana Rede SDK",
          description:
            "The public SDK reference: every package export, its types, and the generated API documentation.",
        }),
      ],
      sidebar: [
        {
          label: "Start",
          items: [{ label: "Introduction", slug: "index" }],
        },
        {
          label: "Components",
          items: componentPages.map((entry) => ({
            label: entry.key,
            link: `/components/${entry.slug}/`,
          })),
        },
        {
          label: "Entry points",
          items: [{ label: "Package exports", link: "/entry-points/" }],
        },
        {
          label: "Behaviours",
          items: [{ label: "Behaviour kinds", link: "/behaviours/" }],
        },
        typeDocSidebarGroup,
      ],
    }),
  ],
});
