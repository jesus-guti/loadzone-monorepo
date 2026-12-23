import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["__tests__/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: {
      // design-system imports itself by package name and declares no self link.
      "@repo": fileURLToPath(new URL("..", import.meta.url)),
    },
  },
});
