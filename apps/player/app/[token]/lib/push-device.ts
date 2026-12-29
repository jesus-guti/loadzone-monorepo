import type { PushOffer } from "@repo/database/reminder-consent";
import { isIos, isStandalone } from "../../lib/platform";

const SERVICE_WORKER_TIMEOUT_MS = 10_000;
const DECLINED = "declined";

export type PlayerPush = {
  readonly publicKey: string;
  readonly offer: PushOffer;
  readonly endpoints: readonly string[];
};

type DeviceMemory =
  | { kind: "new" }
  | { kind: "declined" }
  | { kind: "on"; endpoint: string };

export type DeviceFacts = {
  support: "ready" | "install_required" | "unsupported";
  permission: NotificationPermission;
  endpoint: string | null;
  memory: DeviceMemory;
};

export type PushDeviceState =
  | { kind: "install_required" }
  | { kind: "unsupported" }
  | { kind: "denied"; wasOn: boolean }
  | { kind: "off"; declined: boolean }
  | { kind: "lost" }
  | { kind: "on"; endpoint: string };

export function resolvePushDevice(
  facts: DeviceFacts,
  registered: (endpoint: string) => boolean
): PushDeviceState {
  if (facts.support !== "ready") {
    return { kind: facts.support };
  }
  if (facts.permission === "denied") {
    return { kind: "denied", wasOn: facts.memory.kind === "on" };
  }
  if (
    facts.permission === "granted" &&
    facts.endpoint !== null &&
    registered(facts.endpoint)
  ) {
    return { kind: "on", endpoint: facts.endpoint };
  }
  return facts.memory.kind === "on"
    ? { kind: "lost" }
    : { kind: "off", declined: facts.memory.kind === "declined" };
}

function storageKey(token: string): string {
  return `loadzone:push:${token}`;
}

export function recallDevice(token: string): DeviceMemory {
  try {
    const saved = localStorage.getItem(storageKey(token));
    if (saved === null) {
      return { kind: "new" };
    }
    return saved === DECLINED
      ? { kind: "declined" }
      : { kind: "on", endpoint: saved };
  } catch (error) {
    console.warn(
      "Could not read the notification state of this device.",
      error
    );
    return { kind: "new" };
  }
}

function saveMemory(token: string, value: string): void {
  try {
    localStorage.setItem(storageKey(token), value);
  } catch (error) {
    console.warn(
      "Could not save the notification state of this device.",
      error
    );
  }
}

export function rememberDevice(token: string, endpoint: string): void {
  saveMemory(token, endpoint);
}

export function declineDevice(token: string): void {
  saveMemory(token, DECLINED);
}

export function decodeApplicationServerKey(
  publicKey: string
): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (publicKey.length % 4)) % 4);
  const raw = atob(
    (publicKey + padding).replaceAll("-", "+").replaceAll("_", "/")
  );
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index);
  }
  return output;
}

function usesKey(subscription: PushSubscription, publicKey: string): boolean {
  const { applicationServerKey } = subscription.options;
  if (!applicationServerKey) {
    return true;
  }
  const actual = new Uint8Array(applicationServerKey);
  const expected = decodeApplicationServerKey(publicKey);
  return (
    actual.length === expected.length &&
    expected.every((byte, index) => actual[index] === byte)
  );
}

function detectSupport(): DeviceFacts["support"] {
  if (isIos() && !isStandalone()) {
    return "install_required";
  }
  return "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
    ? "ready"
    : "unsupported";
}

export function activeServiceWorker(): Promise<ServiceWorkerRegistration> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("The service worker did not become active in time."));
    }, SERVICE_WORKER_TIMEOUT_MS);
    navigator.serviceWorker.ready.then((registration) => {
      clearTimeout(timer);
      resolve(registration);
    }, reject);
  });
}

async function currentEndpoint(publicKey: string): Promise<string | null> {
  try {
    const registration = await activeServiceWorker();
    const subscription = await registration.pushManager.getSubscription();
    return subscription && usesKey(subscription, publicKey)
      ? subscription.endpoint
      : null;
  } catch (error) {
    console.error("Could not read the push subscription.", error);
    return null;
  }
}

export async function readDeviceFacts(
  token: string,
  publicKey: string
): Promise<DeviceFacts> {
  const support = detectSupport();
  const permission =
    support === "ready" ? Notification.permission : ("default" as const);
  const endpoint =
    permission === "granted" ? await currentEndpoint(publicKey) : null;
  return { support, permission, endpoint, memory: recallDevice(token) };
}
