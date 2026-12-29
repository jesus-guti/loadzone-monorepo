import "server-only";

import { database } from "@repo/database";
import webPush from "web-push";
import type { Vapid } from "./vapid";

const PUSH_TIMEOUT_MS = 10_000;
const NEW_SUBSCRIPTION_MS = 60_000;

export type PushMessage = {
  title: string;
  body: string;
  url: string;
  ttlSeconds: number;
};

type PushTarget = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: Date;
};

function isGone(error: unknown): boolean {
  return (
    error instanceof webPush.WebPushError &&
    (error.statusCode === 404 || error.statusCode === 410)
  );
}

function mayHaveArrived(error: unknown): boolean {
  return (
    !(error instanceof webPush.WebPushError) ||
    error.statusCode >= 500 ||
    error.statusCode === 408
  );
}

function isNew(subscription: PushTarget): boolean {
  return Date.now() - subscription.createdAt.getTime() < NEW_SUBSCRIPTION_MS;
}

function logFailure(subscription: PushTarget, error: unknown): void {
  const host = URL.canParse(subscription.endpoint)
    ? new URL(subscription.endpoint).host
    : "unparseable";
  const reason =
    error instanceof webPush.WebPushError
      ? `status ${error.statusCode}`
      : String(error instanceof Error ? error.message : error).replaceAll(
          subscription.endpoint,
          "[endpoint]"
        );
  console.error(
    `Push delivery failed: subscription ${subscription.id} at ${host}: ${reason}`
  );
}

export async function sendPush(input: {
  vapid: Vapid;
  subscriptions: readonly PushTarget[];
  message: PushMessage;
}): Promise<{
  sent: number;
  failed: number;
  uncertain: number;
  settling: number;
  expired: number;
}> {
  const { ttlSeconds, ...content } = input.message;
  const payload = JSON.stringify(content);
  const result = { sent: 0, failed: 0, uncertain: 0, settling: 0, expired: 0 };

  for (const subscription of input.subscriptions) {
    try {
      await webPush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        payload,
        {
          vapidDetails: input.vapid,
          TTL: ttlSeconds,
          urgency: "high",
          timeout: PUSH_TIMEOUT_MS,
        }
      );
      result.sent += 1;
    } catch (error) {
      logFailure(subscription, error);
      if (!isGone(error)) {
        result.failed += 1;
        result.uncertain += mayHaveArrived(error) ? 1 : 0;
      } else if (isNew(subscription)) {
        result.failed += 1;
        result.settling += 1;
      } else {
        await database.pushSubscription.deleteMany({
          where: { id: subscription.id },
        });
        result.expired += 1;
      }
    }
  }

  return result;
}
