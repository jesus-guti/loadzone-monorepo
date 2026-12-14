import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const repoRoot = resolve(__dirname, "../../..");
const baseURL = "http://127.0.0.1:3198";

export default defineConfig({
  testDir: ".",
  testMatch: "lineup-drag.spec.ts",
  outputDir: "/tmp/lineup-drag-playwright",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 60_000,
  reporter: "list",
  use: {
    baseURL,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command: "bash apps/app/e2e/start-lineup-drag-server.sh",
    cwd: repoRoot,
    port: 3198,
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [
    {
      name: "desktop",
      grep: /@desktop/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 1400 },
      },
    },
    {
      name: "mobile",
      grep: /@mobile/,
      use: {
        browserName: "chromium",
        hasTouch: true,
        viewport: { width: 390, height: 844 },
      },
    },
  ],
});
