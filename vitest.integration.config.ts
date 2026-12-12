import { defineConfig } from "vitest/config";
import path from "path";

/**
 * DB-backed integration tests. They create and delete their own synthetic
 * fixtures, so they only run against a disposable database whose name ends in
 * "_test" (see tests/integration/setup.ts).
 */
export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["tests/integration/setup.ts"],
    fileParallelism: false,
    testTimeout: 30000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
