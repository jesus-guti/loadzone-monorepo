import { afterEach, expect, it, vi } from "vitest";
import { requireFixtureUrl } from "../../../scripts/e2e/fixture-url";

afterEach(() => vi.unstubAllEnvs());

it.each([
  undefined,
  "",
  "not-a-url",
  "https://player.loadzone.app",
  "https://staging.example.test",
  "http://localhost.example.test",
  "http://localhost@hosted.example.test",
  "ftp://localhost:3003",
  "http://user:password@localhost:3003",
  "http://localhost:3003/check-in",
  "http://localhost:3003/?club=shared",
])("rejects unsafe or missing player URL %s", (value) => {
  vi.stubEnv("E2E_PLAYER_URL", value);
  vi.stubEnv("NEXT_PUBLIC_PLAYER_URL", "http://localhost:3003");
  expect(() => requireFixtureUrl("E2E_PLAYER_URL")).toThrow(
    "Set E2E_PLAYER_URL"
  );
});

it.each([
  ["http://localhost:3000/", "http://localhost:3000"],
  ["http://127.0.0.1:3000", "http://127.0.0.1:3000"],
  ["https://[::1]:3000", "https://[::1]:3000"],
])("accepts an explicit loopback origin %s", (value, origin) => {
  vi.stubEnv("E2E_STAFF_URL", value);
  expect(requireFixtureUrl("E2E_STAFF_URL")).toBe(origin);
});
