/** Two invented site themes. Only the SDK's `themeCss` turns them into CSS. */
export const THEMES = {
  paper: {
    colors: {
      bg: "#fbf7ef",
      surface: "#f2ead9",
      border: "#d9ccae",
      text: "#2b2418",
      textMuted: "#6f624b",
      accent: "#8a4b12",
      accentHover: "#6d3a0c",
      accentContrast: "#ffffff",
    },
    theme: { fonts: { heading: ["Georgia", "serif"], body: ["system-ui"] } },
  },
  night: {
    colors: {
      bg: "#10161f",
      surface: "#1b2431",
      border: "#34425a",
      text: "#eef3fb",
      textMuted: "#9fb0c8",
      accent: "#4fd1b5",
      accentHover: "#7be3cd",
      accentContrast: "#08231d",
    },
    theme: { fonts: { heading: ["Verdana", "sans-serif"], body: ["system-ui"] } },
  },
};
