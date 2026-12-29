"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  registerDevice,
  removeDevice,
  testDevice,
} from "../actions/push-device";
import {
  activeServiceWorker,
  type DeviceFacts,
  declineDevice,
  decodeApplicationServerKey,
  type PlayerPush,
  type PushDeviceState,
  readDeviceFacts,
  recallDevice,
  rememberDevice,
  resolvePushDevice,
} from "../lib/push-device";

const SETTLING_RETRY_DELAYS_MS = [2000, 4000, 8000];

export type PushNotice =
  | "test_sending"
  | "test_sent"
  | "test_failed"
  | "enable_failed"
  | "disable_failed";

export type PushDevice = {
  readonly offer: PlayerPush["offer"];
  readonly state: PushDeviceState;
  readonly notice: PushNotice | null;
  readonly pending: boolean;
  readonly pinned: boolean;
  readonly enable: () => Promise<void>;
  readonly dismiss: () => void;
  readonly disable: (endpoint: string) => Promise<void>;
  readonly sendTest: (endpoint: string) => Promise<void>;
};

export function usePushDevice(
  token: string,
  push: PlayerPush | null
): PushDevice | null {
  const router = useRouter();
  const publicKey = push?.publicKey ?? null;
  const [facts, setFacts] = useState<DeviceFacts | null>(null);
  const [answers, setAnswers] = useState<Readonly<Record<string, boolean>>>({});
  const [serverPush, setServerPush] = useState(push);
  const [notice, setNotice] = useState<PushNotice | null>(null);
  const [pending, setPending] = useState(false);
  const [pinned, setPinned] = useState(false);
  const latestRead = useRef(0);

  const refresh = useCallback(async () => {
    if (publicKey === null) {
      return;
    }
    latestRead.current += 1;
    const read = latestRead.current;
    const next = await readDeviceFacts(token, publicKey);
    if (read === latestRead.current) {
      setFacts(next);
    }
  }, [token, publicKey]);

  useEffect(() => {
    const reread = () => {
      refresh().catch((error: unknown) => {
        console.error("Could not read the notification state.", error);
      });
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        setNotice(null);
        reread();
        router.refresh();
      }
    };
    reread();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      latestRead.current += 1;
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refresh, router]);

  if (serverPush !== push) {
    setServerPush(push);
    setAnswers({});
  }

  const state =
    push && facts
      ? resolvePushDevice(
          facts,
          (endpoint) => answers[endpoint] ?? push.endpoints.includes(endpoint)
        )
      : null;
  const confirmedEndpoint = state?.kind === "on" ? state.endpoint : null;

  useEffect(() => {
    if (confirmedEndpoint !== null) {
      rememberDevice(token, confirmedEndpoint);
    }
  }, [token, confirmedEndpoint]);

  if (!(push && state)) {
    return null;
  }

  const needsAttention =
    (push.offer === "player" || push.offer === "adult") &&
    (state.kind === "lost" ||
      (state.kind === "denied" && state.wasOn) ||
      (state.kind === "off" && !state.declined));
  if (needsAttention && !pinned) {
    setPinned(true);
  }

  const answer = (endpoint: string, registered: boolean) => {
    setAnswers((previous) => ({ ...previous, [endpoint]: registered }));
  };

  const run = async (failure: PushNotice, operation: () => Promise<void>) => {
    setPending(true);
    setNotice(null);
    try {
      await operation();
    } catch (error) {
      console.error(`Push device operation failed: ${failure}.`, error);
      setNotice(failure);
    } finally {
      await refresh();
      setPending(false);
      router.refresh();
    }
  };

  const test = async (endpoint: string) => {
    setNotice("test_sending");
    try {
      let result = await testDevice({ token, endpoint });
      for (const delay of SETTLING_RETRY_DELAYS_MS) {
        if (result !== "settling") {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, delay));
        result = await testDevice({ token, endpoint });
      }
      if (result === "gone") {
        setNotice(null);
        answer(endpoint, false);
        return;
      }
      setNotice(result === "sent" ? "test_sent" : "test_failed");
    } catch (error) {
      console.error("Could not send the test notification.", error);
      setNotice("test_failed");
    }
  };

  const subscribe = async () => {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return;
    }
    const registration = await activeServiceWorker();
    const existing = await registration.pushManager.getSubscription();
    await existing?.unsubscribe();
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeApplicationServerKey(push.publicKey),
    });
    const memory = recallDevice(token);
    const registered = await registerDevice({
      token,
      subscription: subscription.toJSON(),
      replaces: [
        ...(existing ? [existing.endpoint] : []),
        ...(memory.kind === "on" ? [memory.endpoint] : []),
      ],
    });
    answer(subscription.endpoint, registered);
    if (!registered) {
      console.error("The server refused to register this device.");
      setNotice("enable_failed");
      return;
    }
    rememberDevice(token, subscription.endpoint);
    await refresh();
    await test(subscription.endpoint);
  };

  return {
    offer: push.offer,
    state,
    notice,
    pending,
    pinned: pinned || needsAttention,
    enable: () => run("enable_failed", subscribe),
    dismiss: () => {
      declineDevice(token);
      setFacts((current) =>
        current ? { ...current, memory: { kind: "declined" } } : current
      );
      setPinned(false);
    },
    disable: (endpoint) =>
      run("disable_failed", async () => {
        await removeDevice({ token, endpoint });
        declineDevice(token);
        answer(endpoint, false);
      }),
    sendTest: (endpoint) => run("test_failed", () => test(endpoint)),
  };
}
