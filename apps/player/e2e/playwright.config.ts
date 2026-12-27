import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { requireFixtureUrl } from "../../../scripts/e2e/fixture-url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const playerUrl = requireFixtureUrl("E2E_PLAYER_URL");
requireFixtureUrl("E2E_STAFF_URL");

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  reporter: [
    ["list"],
    ["html", { outputFolder: resolve(__dirname, "playwright-report") }],
  ],

  use: {
    baseURL: playerUrl,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
});
