import { defineConfig, devices } from "@playwright/test";

import { requireFixtureUrl } from "../../../scripts/e2e/fixture-url";

export default defineConfig({
  testDir: ".",
  testMatch: "dashboard.spec.ts",
  outputDir: "test-results/dashboard",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 120_000,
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
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
