/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// SDK ходит на тот же origin (/api), dev-сервер проксирует на API
// (vite preview наследует server.proxy).
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:3000";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/api": apiOrigin },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    setupFiles: "./src/vitest.setup.ts",
  },
});
