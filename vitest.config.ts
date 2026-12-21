import { configDefaults, defineConfig } from "vitest/config";

// The browser suite needs a built release and a Chrome binary; it runs through `pnpm test:browser`.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    exclude: [...configDefaults.exclude, "tests/browser/**"],
  },
});
