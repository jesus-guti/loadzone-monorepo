import { defineConfig, devices } from "@playwright/test";

import { requireFixtureUrl } from "../../../scripts/e2e/fixture-url";

export default defineConfig({
  testDir: ".",
  testMatch: ["lineup-drag.spec.ts", "lineup-print.spec.ts"],
  outputDir: "test-results/lineup-drag",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 60_000,
  reporter: "list",
  use: {
    baseURL: requireFixtureUrl("E2E_STAFF_URL"),
    trace: "off",
    screenshot: "off",
    video: "off",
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
