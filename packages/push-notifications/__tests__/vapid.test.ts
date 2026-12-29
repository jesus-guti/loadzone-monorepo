import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readVapid } from "../vapid";

const PUBLIC_KEY = "B".repeat(87);
const PRIVATE_KEY = "k".repeat(43);
const SUBJECT = "push@loadzone.test";

function stubVapid(env: {
  publicKey?: string;
  privateKey?: string;
  subject?: string;
}) {
  vi.stubEnv("VAPID_PUBLIC_KEY", env.publicKey);
  vi.stubEnv("VAPID_PRIVATE_KEY", env.privateKey);
  vi.stubEnv("VAPID_SUBJECT", env.subject);
}

const logged = vi.fn();

beforeEach(() => {
  logged.mockReset();
  vi.spyOn(console, "error").mockImplementation(logged);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it("returns the key pair with a mailto subject", () => {
  stubVapid({
    publicKey: PUBLIC_KEY,
    privateKey: PRIVATE_KEY,
    subject: SUBJECT,
  });
  expect(readVapid()).toEqual({
    publicKey: PUBLIC_KEY,
    privateKey: PRIVATE_KEY,
    subject: "mailto:push@loadzone.test",
  });
  expect(logged).not.toHaveBeenCalled();
});

it("is silently off when nothing is set", () => {
  stubVapid({});
  expect(readVapid()).toBeNull();
  expect(logged).not.toHaveBeenCalled();
});

it.each([
  {
    problem: "a partial set",
    env: { publicKey: PUBLIC_KEY },
    names: "VAPID_PRIVATE_KEY, VAPID_SUBJECT",
  },
  {
    problem: "an empty value",
    env: { publicKey: "", privateKey: PRIVATE_KEY, subject: SUBJECT },
    names: "VAPID_PUBLIC_KEY",
  },
  {
    problem: "a truncated private key",
    env: {
      publicKey: PUBLIC_KEY,
      privateKey: PRIVATE_KEY.slice(1),
      subject: SUBJECT,
    },
    names: "VAPID_PRIVATE_KEY",
  },
  {
    problem: "a subject that is not an email",
    env: {
      publicKey: PUBLIC_KEY,
      privateKey: PRIVATE_KEY,
      subject: "mailto:push@loadzone.test",
    },
    names: "VAPID_SUBJECT",
  },
])("reports only the variable names for $problem", ({ env, names }) => {
  stubVapid(env);
  expect(readVapid()).toBeNull();
  expect(logged.mock.calls).toEqual([
    [`Push is disabled: missing or malformed ${names}`],
  ]);
});
