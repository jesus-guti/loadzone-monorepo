import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const repoRoot = resolve(__dirname, "../../..");

export default defineConfig({
  testDir: ".",
  testMatch: "dashboard.spec.ts",
  outputDir: "/tmp/dashboard-playwright",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 120_000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3199",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command: "bash apps/app/e2e/start-dashboard-server.sh",
    cwd: repoRoot,
    port: 3199,
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
