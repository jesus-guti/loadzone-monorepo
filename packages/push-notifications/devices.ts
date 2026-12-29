import "server-only";

import { database } from "@repo/database";
import {
  consentStateAfterOptOut,
  consentStateAfterSubscribe,
  mayDeliverPush,
  playerPushConsentSelect,
  resolvePlayerPushConsent,
} from "@repo/database/reminder-consent";
import { z } from "zod";
import { sendPush } from "./send";
import { base64UrlKey, readVapid } from "./vapid";

const TEST_PUSH_TTL_SECONDS = 300;

const PUSH_SERVICE_HOST =
  /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com))$/;

export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/, hostname: PUSH_SERVICE_HOST }),
  keys: z.object({ p256dh: base64UrlKey(87), auth: base64UrlKey(22) }),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export type TestPushResult = "sent" | "settling" | "failed" | "gone";

export function registerPushDevice(input: {
  token: string;
  subscription: PushSubscriptionInput;
  replaces: readonly string[];
}): Promise<boolean> {
  const { endpoint, keys } = input.subscription;

  return database.$transaction(
    async (tx) => {
      const player = await tx.player.findUnique({
        where: { token: input.token, isArchived: false },
        select: { id: true, ...playerPushConsentSelect },
      });
      if (!player) {
        return false;
      }
      const { offer } = resolvePlayerPushConsent(player);
      if (offer !== "player" && offer !== "adult") {
        return false;
      }

      const replaced = input.replaces.filter((old) => old !== endpoint);
      await tx.pushSubscription.deleteMany({
        where: { playerId: player.id, endpoint: { in: replaced } },
      });
      const device = { playerId: player.id, ...keys };
      await tx.pushSubscription.upsert({
        where: { endpoint },
        create: { endpoint, ...device },
        update: device,
      });
      await tx.player.update({
        where: {
          id: player.id,
          isArchived: false,
          reminderConsentState: player.reminderConsentState,
        },
        data: {
          reminderConsentState: consentStateAfterSubscribe(
            player.reminderConsentState
          ),
        },
      });
      return true;
    },
    { isolationLevel: "Serializable" }
  );
}

export async function removePushDevice(input: {
  token: string;
  endpoint: string;
}): Promise<void> {
  await database.$transaction(
    async (tx) => {
      const player = await tx.player.findUnique({
        where: { token: input.token, isArchived: false },
        select: { id: true, ...playerPushConsentSelect },
      });
      if (!player) {
        throw new Error("Cannot remove push device: player not found");
      }

      await tx.pushSubscription.deleteMany({
        where: { playerId: player.id, endpoint: input.endpoint },
      });
      if (player.reminderConsentState !== "OPTED_IN") {
        return;
      }
      const remaining = await tx.pushSubscription.count({
        where: { playerId: player.id },
      });
      if (remaining > 0) {
        return;
      }
      await tx.player.update({
        where: {
          id: player.id,
          isArchived: false,
          reminderConsentState: player.reminderConsentState,
        },
        data: {
          reminderConsentState: consentStateAfterOptOut(
            player.reminderConsentState,
            resolvePlayerPushConsent(player).mode
          ),
        },
      });
    },
    { isolationLevel: "Serializable" }
  );
}

export async function sendTestPush(input: {
  token: string;
  endpoint: string;
}): Promise<TestPushResult> {
  const player = await database.player.findUnique({
    where: { token: input.token, isArchived: false },
    select: {
      ...playerPushConsentSelect,
      subscriptions: {
        where: { endpoint: input.endpoint },
        select: {
          id: true,
          endpoint: true,
          p256dh: true,
          auth: true,
          createdAt: true,
        },
      },
    },
  });
  if (!player || player.subscriptions.length === 0) {
    return "gone";
  }

  const vapid = readVapid();
  if (!(vapid && mayDeliverPush(resolvePlayerPushConsent(player)))) {
    return "failed";
  }

  const result = await sendPush({
    vapid,
    subscriptions: player.subscriptions,
    message: {
      title: "Notificaciones activadas",
      body: "Así te llegarán los avisos de LoadZone.",
      url: `/${input.token}`,
      ttlSeconds: TEST_PUSH_TTL_SECONDS,
    },
  });
  if (result.expired > 0) {
    return "gone";
  }
  if (result.settling > 0) {
    return "settling";
  }
  return result.sent > 0 ? "sent" : "failed";
}
