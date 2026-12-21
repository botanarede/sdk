import { defineConfig } from "vitest/config";

// Each case retries once to absorb browser startup flakiness.
export default defineConfig({
  test: {
    include: ["tests/browser/**/*.test.ts"],
    retry: 1,
  },
});
