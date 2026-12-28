import { shouldServeStreamingMetadata } from "next/dist/server/lib/streaming-metadata";
import { expect, it, vi } from "vitest";
import nextConfig from "@/next.config";

vi.mock("@/env", () => ({ env: {} }));

it.each([
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
])("keeps the manifest link in the head instead of streaming it into the body for %s", (userAgent) => {
  expect(
    shouldServeStreamingMetadata(userAgent, nextConfig.htmlLimitedBots?.source)
  ).toBe(false);
});
