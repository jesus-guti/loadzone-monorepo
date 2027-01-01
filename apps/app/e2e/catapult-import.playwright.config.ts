import { defineConfig, devices } from "@playwright/test";

import { requireFixtureUrl } from "../../../scripts/e2e/fixture-url";

export default defineConfig({
  testDir: ".",
  testMatch: "catapult-import.spec.ts",
  outputDir: "test-results/catapult-import",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 180_000,
  reporter: "list",
  use: {
    baseURL: requireFixtureUrl("E2E_STAFF_URL"),
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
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
