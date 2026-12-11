import { defineConfig } from "vitest/config";

// Тесты — только исходники: сборка в dist/ не должна удваивать прогон.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
  },
});
