import { afterEach, describe, expect, it, vi } from "vitest";
import {
  readDeviceFacts,
  resolvePushDevice,
} from "../app/[token]/lib/push-device";

const endpoint = "https://push.example.com/device";
const ready = {
  support: "ready",
  permission: "granted",
  endpoint,
  memory: { kind: "new" },
} as const;
const wasOn = { kind: "on", endpoint } as const;
const listed = () => true;
const unlisted = () => false;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolvePushDevice", () => {
  it.each([
    [
      "an iPhone outside the Home Screen",
      { ...ready, support: "install_required" },
      listed,
      { kind: "install_required" },
    ],
    [
      "a browser without push",
      { ...ready, support: "unsupported" },
      listed,
      { kind: "unsupported" },
    ],
    [
      "a blocked device that was never on",
      { ...ready, permission: "denied" },
      listed,
      { kind: "denied", wasOn: false },
    ],
    [
      "a blocked device that was on",
      { ...ready, permission: "denied", memory: wasOn },
      listed,
      { kind: "denied", wasOn: true },
    ],
    ["a listed subscription", ready, listed, { kind: "on", endpoint }],
    [
      "a new device",
      { ...ready, endpoint: null },
      listed,
      { kind: "off", declined: false },
    ],
    [
      "a device that said no",
      { ...ready, endpoint: null, memory: { kind: "declined" } },
      listed,
      { kind: "off", declined: true },
    ],
    [
      "an unlisted subscription",
      ready,
      unlisted,
      { kind: "off", declined: false },
    ],
    [
      "a vanished subscription",
      { ...ready, endpoint: null, memory: wasOn },
      listed,
      { kind: "lost" },
    ],
    [
      "a reset permission",
      { ...ready, permission: "default", memory: wasOn },
      listed,
      { kind: "lost" },
    ],
  ] as const)("reads %s", (_name, facts, registered, expected) => {
    expect(resolvePushDevice(facts, registered)).toEqual(expected);
  });
});

describe("readDeviceFacts", () => {
  function stubBrowser(applicationServerKey: ArrayBuffer | null) {
    vi.stubGlobal("window", { PushManager: class {}, Notification: class {} });
    vi.stubGlobal("Notification", { permission: "granted" });
    vi.stubGlobal("localStorage", { getItem: () => null });
    vi.stubGlobal("navigator", {
      userAgent: "Android",
      serviceWorker: {
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => ({
              endpoint,
              options: { applicationServerKey },
            }),
          },
        }),
      },
    });
  }

  it("keeps a subscription made with the current public key", async () => {
    stubBrowser(Uint8Array.of(107, 101, 121).buffer);

    expect(await readDeviceFacts("player-token", "a2V5")).toEqual({
      support: "ready",
      permission: "granted",
      endpoint,
      memory: { kind: "new" },
    });
  });

  it("keeps a subscription whose browser does not report its key", async () => {
    stubBrowser(null);

    expect((await readDeviceFacts("player-token", "a2V5")).endpoint).toBe(
      endpoint
    );
  });

  it("ignores a subscription made with another public key", async () => {
    stubBrowser(Uint8Array.of(111, 108, 100).buffer);

    expect((await readDeviceFacts("player-token", "a2V5")).endpoint).toBeNull();
  });
});
