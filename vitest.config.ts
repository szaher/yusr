import { configDefaults, defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    // Unit tests only. Playwright specs live in e2e/ and DB-backed tests in
    // tests/integration/ (run with `pnpm test:integration`).
    exclude: [...configDefaults.exclude, "e2e/**", "tests/integration/**", "prisma/generated/**"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
