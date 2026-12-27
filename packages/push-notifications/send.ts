import "server-only";

import { database } from "@repo/database";
import webPush from "web-push";
import { keys } from "./keys";

const PUSH_TIMEOUT_MS = 10_000;

type PushPayload = {
  title: string;
  body: string;
  url?: string;
};

function getWebPush(): typeof webPush {
  const env = keys();

  if (!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT)) {
    throw new Error("VAPID keys not configured");
  }

  webPush.setVapidDetails(
    `mailto:${env.VAPID_SUBJECT}`,
    env.VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_KEY
  );

  return webPush;
}

export class PushSetupError extends Error {}

async function preparePush(playerId: string) {
  try {
    const push = getWebPush();
    const subscriptions = await database.pushSubscription.findMany({
      where: { playerId },
    });
    return { push, subscriptions };
  } catch (cause) {
    throw new PushSetupError("Could not prepare push delivery", { cause });
  }
}

export async function sendPushToPlayer(
  playerId: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number; uncertain: number }> {
  const { push, subscriptions } = await preparePush(playerId);

  let sent = 0;
  let failed = 0;
  let uncertain = 0;

  for (const sub of subscriptions) {
    try {
      await push.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(payload),
        { timeout: PUSH_TIMEOUT_MS }
      );
      sent += 1;
    } catch (error) {
      failed += 1;
      if (
        !(error instanceof webPush.WebPushError) ||
        error.statusCode >= 500 ||
        error.statusCode === 408
      ) {
        uncertain += 1;
      } else if (error.statusCode === 404 || error.statusCode === 410) {
        await database.pushSubscription.deleteMany({
          where: { id: sub.id, playerId },
        });
      }
    }
  }

  return { sent, failed, uncertain };
}

export async function sendPushToTeam(
  teamId: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number }> {
  const players = await database.player.findMany({
    where: { teamId, isArchived: false },
    select: { id: true },
  });

  let totalSent = 0;
  let totalFailed = 0;

  for (const player of players) {
    const result = await sendPushToPlayer(player.id, payload);
    totalSent += result.sent;
    totalFailed += result.failed;
  }

  return { sent: totalSent, failed: totalFailed };
}
