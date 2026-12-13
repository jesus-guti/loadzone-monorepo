import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  test: {
    exclude: [...configDefaults.exclude, "e2e/**"],
    environment: "jsdom",
    env: {
      NEXT_PUBLIC_APP_URL:
        process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3000",
      NEXT_PUBLIC_WEB_URL:
        process.env.NEXT_PUBLIC_WEB_URL ?? "http://127.0.0.1:3001",
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgresql://user:pass@127.0.0.1:5432/loadzone_vitest",
      AUTH_SECRET: process.env.AUTH_SECRET ?? "test-auth-secret",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(dirname, "./"),
      "@repo": path.resolve(dirname, "../../packages"),
      "server-only": path.resolve(
        dirname,
        "../../packages/database/test/shims/server-only-empty.ts"
      ),
    },
  },
});
