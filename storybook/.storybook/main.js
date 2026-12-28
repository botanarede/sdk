/** Local component workshop for the linked SDK. Never hosted; stories are generated (see scripts/). */
export default {
  stories: ["../stories/generated/*.stories.js"],
  framework: { name: "@storybook/react-vite", options: {} },
  core: { disableTelemetry: true },
  // argTypes come from the design manifest, so no docgen pass over the SDK build.
  typescript: { reactDocgen: false },
  viteFinal: (config) => ({
    ...config,
    // The linked SDK would otherwise load React from the repository root install as a second copy.
    resolve: { ...config.resolve, dedupe: ["react", "react-dom"] },
  }),
};
